import React from 'react';
import GlassCard from '../../../components/Common/GlassCard';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminCommon.css';

export default function FinanceReports() {
  useTitle('Finance Reports');
  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Finance Reports</h1>
          <p className="admin-subtitle">Operational intelligence and financial reports.</p>
        </div>
      </div>
      <GlassCard>
        <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(255,255,255,0.4)' }}>
          Finance reports will load here.
        </div>
      </GlassCard>
    </div>
  );
}
