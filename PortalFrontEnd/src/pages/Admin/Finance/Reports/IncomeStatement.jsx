import React from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function IncomeStatement() {
  useTitle('Income Statement');

  const renderContent = (data) => (
    <>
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
    </>
  );

  const renderCustomFooter = null;

  return (
    <FinancialReportWrapper 
      title="Income Statement"
      subtitle="Profit & Loss Report"
      endpoint="/finance/reports/income-statement/"
      isAsOfOnly={false}
      renderContent={renderContent}
      renderCustomFooter={renderCustomFooter}
    />
  );
}
