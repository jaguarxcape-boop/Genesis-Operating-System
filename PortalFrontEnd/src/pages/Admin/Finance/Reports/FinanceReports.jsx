import React from 'react';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../../../routes/paths';
import { PieChart, TrendingUp, BarChart, Activity, ShieldAlert, ArrowLeft } from 'lucide-react';
import '../../AdminFinance.css';
import GlassCard from '../../../../components/Common/GlassCard';

export default function FinanceReports() {
  const navigate = useNavigate();

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-title">Finance Reports Hub</h1>
          <p className="admin-subtitle">Comprehensive financial analytics and statements</p>
        </div>
        <button className="back-link-btn" onClick={() => navigate(PATHS.ADMIN.FINANCE_DASHBOARD)}>
          <ArrowLeft size={16} style={{ marginRight: '0.5rem' }} /> Back to Finance Hub
        </button>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '1.5rem',
        marginTop: '2rem'
      }}>
        {/* Placeholder for Trial Balance */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
              <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(52, 211, 153, 0.1)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Activity size={20} />
              </div>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem' }}>Trial Balance</h3>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>View the consolidated trial balance for the current fiscal period.</p>
            <button className="finance-report-btn" onClick={() => navigate(PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE)}>View Report</button>
          </div>
        </GlassCard>

        {/* Placeholder for Income Statement */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
              <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <TrendingUp size={20} />
              </div>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem' }}>Income Statement</h3>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Track revenue and expenses across your institutional charts.</p>
            <button className="finance-report-btn" onClick={() => navigate(PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT)}>View Report</button>
          </div>
        </GlassCard>

        {/* Placeholder for Balance Sheet */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
              <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(168, 85, 247, 0.1)', color: '#a855f7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <BarChart size={20} />
              </div>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem' }}>Balance Sheet</h3>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Review the institutional assets, liabilities, and equity balances.</p>
            <button className="finance-report-btn" onClick={() => navigate(PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET)}>View Report</button>
          </div>
        </GlassCard>
        
        {/* Placeholder for Cash Flow */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
              <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldAlert size={20} />
              </div>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem' }}>Cash Flow Statement</h3>
            </div>
            <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Monitor the inflow and outflow of cash across accounts.</p>
            <button className="finance-report-btn" onClick={() => navigate(PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW)}>View Report</button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
