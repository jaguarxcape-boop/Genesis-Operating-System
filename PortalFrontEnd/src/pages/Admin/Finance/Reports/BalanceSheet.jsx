import React from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function BalanceSheet() {
  useTitle('Balance Sheet');

  const renderContent = (data) => (
    <>
      {/* Assets */}
            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Assets</h4>
            <table className="u-w-full u-text-left u-mb-8">
              <tbody>
                {data.assets.map((line) => (
                  <tr key={line.account_id} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4">{line.account_code} - {line.account_name}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td className="u-py-3 u-pl-4 uppercase">Total Assets</td>
                  <td className="u-py-3 u-text-right border-t-4 border-double border-slate-900 u-text-lg">
                    {Number(data.total_assets).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Liabilities */}
            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Liabilities</h4>
            <table className="u-w-full u-text-left u-mb-8">
              <tbody>
                {data.liabilities.map((line) => (
                  <tr key={line.account_id} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4">{line.account_code} - {line.account_name}</td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td className="u-py-3 u-pl-4 uppercase">Total Liabilities</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    {Number(data.total_liabilities).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Equity */}
            <h4 className="u-text-lg u-font-bold u-mb-4 u-border-b border-slate-300 u-pb-2">Equity</h4>
            <table className="u-w-full u-text-left u-mb-8">
              <tbody>
                {data.equity.map((line) => (
                  <tr key={line.account_id} className="border-b border-slate-200">
                    <td className="u-py-2 u-pl-4">
                      {line.account_code} - {line.account_name}
                      {line.account_id === 'net_income_calculated' && <span className="u-text-xs u-text-slate-400 u-ml-2">(Calculated from P&L)</span>}
                    </td>
                    <td className="u-py-2 u-text-right">
                      {Number(line.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </td>
                  </tr>
                ))}
                <tr className="u-font-bold u-text-slate-800">
                  <td className="u-py-3 u-pl-4 uppercase">Total Equity</td>
                  <td className="u-py-3 u-text-right border-t border-slate-400">
                    {Number(data.total_equity).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                </tr>
              </tbody>
            </table>
            
            {/* Liabilities & Equity */}
            <table className="u-w-full u-text-left u-mt-4">
              <tbody>
                <tr className="u-font-bold u-text-lg border-t-4 border-double border-slate-900">
                  <td className="u-py-4 uppercase">Total Liabilities & Equity</td>
                  <td className="u-py-4 u-text-right">
                    {Number(data.total_liabilities_and_equity).toLocaleString(undefined, {minimumFractionDigits: 2})}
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
      title="Balance Sheet"
      subtitle="Statement of Financial Position"
      endpoint="/finance/reports/balance-sheet/"
      isAsOfOnly={true}
      renderContent={renderContent}
      renderCustomFooter={renderCustomFooter}
    />
  );
}
