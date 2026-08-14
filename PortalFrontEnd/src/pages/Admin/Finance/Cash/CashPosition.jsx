import React, { useEffect, useState } from 'react';
import { DollarSign, Building2 } from 'lucide-react';
import '../../AdminFinance.css';
import GlassCard from '../../../../components/Common/GlassCard';
import { apiGet } from '../../../../api/auth/client';
import { useTitle } from '../../../../hooks/useTitle';
import '../../AdminCommon.css';

export default function CashPosition() {
  useTitle('Cash Position Dashboard');

  const [position, setPosition] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await apiGet('/finance/cash-position/');
        setPosition(res);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Cash Position</h1>
          <p className="admin-subtitle">Real-time aggregation of all active bank balances based on the General Ledger.</p>
        </div>
      </div>

      {loading ? (
        <div className="u-p-12 u-text-center">Loading...</div>
      ) : (
        <>
          <div className="u-grid u-grid-cols-1 md:u-grid-cols-3 u-gap-6 u-mb-8">
            <GlassCard className="u-p-6 u-bg-gradient-to-br from-slate-900 to-cyan-950 border border-cyan-800/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-20">
                <DollarSign size={80} className="text-cyan-400" />
              </div>
              <h3 className="text-slate-400 u-font-medium u-text-sm u-mb-1 relative z-10 uppercase tracking-wider">Total Cash Equivalents</h3>
              <div className="u-text-4xl u-font-bold text-white relative z-10">
                GHS {Number(position?.total_cash || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}
              </div>
            </GlassCard>
          </div>

          <h2 className="u-text-xl u-font-bold text-cyan-400 u-mb-4">Account Breakdown</h2>
          <div className="u-grid u-grid-cols-1 md:u-grid-cols-2 lg:u-grid-cols-3 u-gap-6">
            {position?.details?.map(acc => (
              <GlassCard key={acc.bank_account_id} className="u-p-6 u-flex u-flex-col hover:border-cyan-500/30 transition-colors">
                <div className="u-flex u-items-center u-mb-4">
                  <div className="u-bg-slate-800 u-p-3 u-rounded-full u-mr-4">
                    <Building2 className="text-cyan-400" size={24} />
                  </div>
                  <div>
                    <h3 className="u-font-bold text-white">{acc.name}</h3>
                    <p className="u-text-sm text-slate-400">{acc.bank_name}</p>
                  </div>
                </div>
                <div className="u-mt-auto u-pt-4 border-t border-slate-700/50">
                  <p className="u-text-xs text-slate-500 u-mb-1 font-mono">{acc.account_number}</p>
                  <div className="u-text-2xl u-font-bold text-emerald-400">
                    GHS {Number(acc.balance).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </div>
                </div>
              </GlassCard>
            ))}
            {position?.details?.length === 0 && (
              <div className="col-span-full u-p-8 u-text-center text-slate-500 bg-slate-900/50 rounded-xl border border-dashed border-slate-700">
                No active bank accounts found. Configure Bank Accounts to see cash position.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
