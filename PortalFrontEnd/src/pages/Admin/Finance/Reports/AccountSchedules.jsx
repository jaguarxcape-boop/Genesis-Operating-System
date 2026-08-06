import React from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function AccountSchedules() {
  useTitle('Account Schedules');

  const renderContent = (data) => (
    <>
      <table className="u-w-full u-text-left u-text-sm">
        <thead>
          <tr className="border-b-2 border-slate-300">
            <th className="u-py-2 u-font-bold uppercase">Date</th>
            <th className="u-py-2 u-font-bold uppercase">Journal #</th>
            <th className="u-py-2 u-font-bold uppercase">Description</th>
            <th className="u-py-2 u-font-bold uppercase">Reference</th>
            <th className="u-py-2 u-font-bold uppercase u-text-right">Debit</th>
            <th className="u-py-2 u-font-bold uppercase u-text-right">Credit</th>
            <th className="u-py-2 u-font-bold uppercase u-text-right">Running Balance</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line, idx) => (
            <tr key={idx} className="border-b border-slate-200">
              <td className="u-py-2 u-text-xs u-text-slate-600">{line.date}</td>
              <td className="u-py-2 u-font-mono u-text-xs">{line.journal_number}</td>
              <td className="u-py-2">{line.description}</td>
              <td className="u-py-2 u-text-xs u-text-slate-500">{line.reference || '-'}</td>
              <td className="u-py-2 u-text-right">
                {Number(line.debit) > 0 ? Number(line.debit).toLocaleString(undefined, {minimumFractionDigits: 2}) : '-'}
              </td>
              <td className="u-py-2 u-text-right">
                {Number(line.credit) > 0 ? Number(line.credit).toLocaleString(undefined, {minimumFractionDigits: 2}) : '-'}
              </td>
              <td className="u-py-2 u-text-right u-font-medium">
                {Number(line.running_balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
              </td>
            </tr>
          ))}
          {/* Closing Balance Row */}
          <tr className="border-t-2 border-slate-900 u-font-bold">
            <td colSpan="6" className="u-py-4 u-text-right uppercase">Closing Balance</td>
            <td className="u-py-4 u-text-right border-b-4 border-double border-slate-900 u-text-lg">
              {Number(data.closing_balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return (
    <FinancialReportWrapper 
      title="Account Schedules"
      subtitle="Detailed Transaction Ledger"
      endpoint="/finance/reports/account-schedules/"
      isAsOfOnly={false}
      renderContent={renderContent}
    />
  );
}
