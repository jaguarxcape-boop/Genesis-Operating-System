import React from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function TrialBalance() {
  useTitle('Trial Balance');

  const renderContent = (data) => (
    <>
      <table className="u-w-full u-text-left u-text-sm">
        <thead>
          <tr className="border-b-2 border-slate-300">
            <th className="u-py-2 u-font-bold uppercase">Account Code</th>
            <th className="u-py-2 u-font-bold uppercase">Account Name</th>
            <th className="u-py-2 u-font-bold uppercase u-text-right">Debit</th>
            <th className="u-py-2 u-font-bold uppercase u-text-right">Credit</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line) => (
            <tr key={line.account_id} className="border-b border-slate-200">
              <td className="u-py-2 u-font-mono u-text-xs">{line.account_code}</td>
              <td className="u-py-2">{line.account_name}</td>
              <td className="u-py-2 u-text-right">
                {line.normal_balance === 'DEBIT' && line.net_balance > 0 ? Number(line.net_balance).toLocaleString(undefined, {minimumFractionDigits: 2}) : '-'}
              </td>
              <td className="u-py-2 u-text-right">
                {line.normal_balance === 'CREDIT' && line.net_balance > 0 ? Number(line.net_balance).toLocaleString(undefined, {minimumFractionDigits: 2}) : '-'}
              </td>
            </tr>
          ))}
          {/* Totals Row */}
          <tr className="border-t-2 border-slate-900 u-font-bold">
            <td colSpan="2" className="u-py-4 u-text-right uppercase">Total</td>
            <td className="u-py-4 u-text-right border-b-4 border-double border-slate-900">
              {Number(data.total_debit).toLocaleString(undefined, {minimumFractionDigits: 2})}
            </td>
            <td className="u-py-4 u-text-right border-b-4 border-double border-slate-900">
              {Number(data.total_credit).toLocaleString(undefined, {minimumFractionDigits: 2})}
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );

  const renderCustomFooter = (data) => (
    <div>
      Status: {data.is_balanced ? <span className="u-text-emerald-600 u-font-bold">BALANCED</span> : <span className="u-text-red-600 u-font-bold">UNBALANCED</span>}
    </div>
  );

  return (
    <FinancialReportWrapper 
      title="Trial Balance"
      subtitle="Summary of Balances"
      endpoint="/finance/reports/trial-balance/"
      isAsOfOnly={false}
      renderContent={renderContent}
      renderCustomFooter={renderCustomFooter}
    />
  );
}
