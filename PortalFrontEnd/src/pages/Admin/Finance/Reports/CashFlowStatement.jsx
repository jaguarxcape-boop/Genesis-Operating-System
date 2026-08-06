import React from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function CashFlowStatement() {
  useTitle('Cash Flow Statement');

  const renderContent = (data) => (
    <>
      <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Cash Inflows</h4>
            <table className="u-w-full u-text-left u-mb-6">
              <tbody>
                {data.activities.filter(a => a.type === 'INFLOW').map((line, idx) => (
                  <tr key={idx} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4 u-w-32 u-text-xs u-text-slate-500">{line.date}</td>
                    <td className="u-py-2">{line.description}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.amount).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td colSpan="2" className="u-py-3 u-pl-4 uppercase">Total Inflows</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    {Number(data.total_inflow).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>

            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Cash Outflows</h4>
            <table className="u-w-full u-text-left u-mb-6">
              <tbody>
                {data.activities.filter(a => a.type === 'OUTFLOW').map((line, idx) => (
                  <tr key={idx} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4 u-w-32 u-text-xs u-text-slate-500">{line.date}</td>
                    <td className="u-py-2">{line.description}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.amount).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td colSpan="2" className="u-py-3 u-pl-4 uppercase">Total Outflows</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    ({Number(data.total_outflow).toLocaleString(undefined, {minimumFractionDigits: 2})})
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Net Cash Flow */}
            <table className="u-w-full u-text-left u-mt-8">
              <tbody>
                <tr className="u-font-bold u-text-lg border-t-4 border-double border-slate-900">
                  <td className="u-py-4 uppercase">Net Increase / (Decrease) in Cash</td>
                  <td className={`u-py-4 u-text-right ${data.net_cash_flow < 0 ? 'u-text-red-600' : 'u-text-emerald-700'}`}>
                    {Number(data.net_cash_flow).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>
    </>
  );

  const renderCustomFooter = null;

  return (
    <FinancialReportWrapper 
      title="Cash Flow Statement"
      subtitle="Operating, Investing, and Financing Cash Flows"
      endpoint="/finance/reports/cash-flow/"
      isAsOfOnly={false}
      renderContent={renderContent}
      renderCustomFooter={renderCustomFooter}
    />
  );
}
