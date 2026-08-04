import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Printer, AlertCircle, Calendar } from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function IncomeStatement() {
  useTitle('Income Statement');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    period_id: ''
  });
  const [periods, setPeriods] = useState([]);

  const fetchPeriods = useCallback(async () => {
    try {
      const res = await apiGet('/finance/accounting-periods/');
      setPeriods(res?.results || res || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      if (filters.start_date) query.append('start_date', filters.start_date);
      if (filters.end_date) query.append('end_date', filters.end_date);
      if (filters.period_id) query.append('period_id', filters.period_id);
      
      const res = await apiGet(`/finance/reports/income-statement/?${query.toString()}`);
      setData(res);
    } catch (err) {
      console.error('Failed to fetch report:', err);
      setError(err.message || 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchPeriods();
    fetchReport();
  }, [fetchPeriods, fetchReport]);

  const handlePrint = () => {
    window.print();
  };

  const handleFilterChange = (e) => {
    setFilters({ ...filters, [e.target.name]: e.target.value });
  };

  return (
    <div className="container-premium">
      {/* Header - Hidden in Print */}
      <div className="admin-header u-print-hidden">
        <div>
          <h1 className="admin-title">Income Statement</h1>
          <p className="admin-subtitle">Profit & Loss Report</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={handlePrint} icon={Printer}>
            Print / PDF
          </PremiumButton>
          <PremiumButton variant="primary" onClick={fetchReport} icon={RefreshCw} loading={loading}>
            Generate Report
          </PremiumButton>
        </div>
      </div>

      {/* Filters - Hidden in Print */}
      <GlassCard className="u-mb-6 u-print-hidden u-p-4">
        <div className="u-flex u-gap-4 u-items-end">
          <div className="form-group u-mb-0 u-flex-1">
            <label className="genesis-label">Accounting Period</label>
            <select name="period_id" value={filters.period_id} onChange={handleFilterChange} className="genesis-select">
              <option value="">All Periods / Custom Date</option>
              {periods.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.start_date} to {p.end_date})</option>
              ))}
            </select>
          </div>
          <div className="form-group u-mb-0 u-flex-1">
            <label className="genesis-label">Start Date</label>
            <input type="date" name="start_date" value={filters.start_date} onChange={handleFilterChange} className="genesis-input" disabled={!!filters.period_id} />
          </div>
          <div className="form-group u-mb-0 u-flex-1">
            <label className="genesis-label">End Date</label>
            <input type="date" name="end_date" value={filters.end_date} onChange={handleFilterChange} className="genesis-input" disabled={!!filters.period_id} />
          </div>
        </div>
      </GlassCard>

      {/* Report Content */}
      <div className="u-bg-white u-text-slate-900 u-p-8 u-rounded-xl u-shadow-xl print-container" style={{ minHeight: '800px' }}>
        <div className="u-text-center u-mb-8 border-b-2 border-slate-900 pb-4">
          <h2 className="u-text-2xl u-font-bold uppercase tracking-wider">Genesis OS</h2>
          <h3 className="u-text-xl u-font-semibold mt-2">Income Statement</h3>
          <p className="u-text-sm u-text-slate-600 mt-1">
            {filters.period_id ? `Period ID: ${filters.period_id}` : `Date Range: ${filters.start_date || 'Inception'} to ${filters.end_date || 'Today'}`}
          </p>
        </div>

        {loading ? (
          <div className="u-p-12 u-text-center">
            <div className="u-animate-spin u-inline-block u-w-8 u-h-8 u-border-2 u-border-cyan-600 u-border-t-transparent u-rounded-full u-mb-4" />
            <p>Generating Income Statement...</p>
          </div>
        ) : error ? (
          <div className="u-p-8 u-text-center u-text-red-600 u-bg-red-50">
            <AlertCircle className="u-mx-auto u-mb-2" size={32} />
            <p>{error}</p>
          </div>
        ) : !data ? (
          <div className="u-p-12 u-text-center u-text-slate-500">
            <Calendar className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p className="u-text-lg">No data available for the selected period.</p>
          </div>
        ) : (
          <div className="u-text-sm">
            {/* Revenues */}
            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Revenues</h4>
            <table className="u-w-full u-text-left u-mb-6">
              <tbody>
                {data.revenues.map((line) => (
                  <tr key={line.account_id} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4">{line.account_code} - {line.account_name}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td className="u-py-3 u-pl-4 uppercase">Total Revenues</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    {Number(data.total_revenue).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Expenses */}
            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Expenses</h4>
            <table className="u-w-full u-text-left u-mb-6">
              <tbody>
                {data.expenses.map((line) => (
                  <tr key={line.account_id} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4">{line.account_code} - {line.account_name}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td className="u-py-3 u-pl-4 uppercase">Total Expenses</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    {Number(data.total_expense).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Net Income */}
            <table className="u-w-full u-text-left u-mt-8">
              <tbody>
                <tr className="u-font-bold u-text-lg border-t-4 border-double border-slate-900">
                  <td className="u-py-4 uppercase">Net Surplus / (Deficit)</td>
                  <td className={`u-py-4 u-text-right ${data.net_income < 0 ? 'u-text-red-600' : 'u-text-emerald-700'}`}>
                    {Number(data.net_income).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <div className="u-mt-12 u-text-sm u-text-slate-500">
            Generated on: {new Date().toLocaleString()}
          </div>
        )}
      </div>

      <style jsx="true">{`
        @media print {
          body * { visibility: hidden; }
          .print-container, .print-container * { visibility: visible; }
          .print-container { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; }
          .u-print-hidden { display: none !important; }
        }
      `}</style>
    </div>
  );
}
