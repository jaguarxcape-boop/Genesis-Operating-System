import React from 'react';
import GlassCard from '../../../components/Common/GlassCard';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminCommon.css';

export default function ReceiptViewer() {
  useTitle('Receipts');
  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Receipts</h1>
          <p className="admin-subtitle">View and print student payment receipts.</p>
        </div>
      </div>
      <GlassCard>
        <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(255,255,255,0.4)' }}>
          Receipts viewer will load here.
        </div>
      </GlassCard>
    </div>
  );
}
