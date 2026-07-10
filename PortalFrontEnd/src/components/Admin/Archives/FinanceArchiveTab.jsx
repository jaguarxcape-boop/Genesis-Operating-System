import React, { useEffect, useState } from 'react';
import { useArchiveStore } from '../../../store/archiveStore';
import { archiveApi } from '../../../api/admin/archives';

const FinanceArchiveTab = () => {
  const { selectedYearId, selectedTermId } = useArchiveStore();
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (selectedYearId) {
      loadData();
    }
  }, [selectedYearId, selectedTermId]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const response = await archiveApi.getTransactions(selectedYearId, { term_id: selectedTermId || undefined });
      setData(response.results || response || []);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(amount);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="genesis-table-wrapper" style={{ flex: 1, overflow: 'auto' }}>
        {isLoading ? (
          <div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
          </div>
        ) : data.length === 0 ? (
          <div className="empty-state">No financial transactions found for this year.</div>
        ) : (
          <table className="genesis-table genesis-illuminated" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Admission #</th>
                <th>Term</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map(row => (
                <tr key={row.id}>
                  <td>{new Date(row.timestamp).toLocaleDateString()}</td>
                  <td style={{ fontWeight: '500' }}>{row.student_name}</td>
                  <td>{row.admission_number}</td>
                  <td>{row.term_name}</td>
                  <td>{row.transaction_type}</td>
                  <td style={{ fontWeight: 'bold' }}>{formatCurrency(row.amount)}</td>
                  <td>{row.payment_method || '-'}</td>
                  <td>
                    <span style={{ 
                      padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem',
                      background: row.status === 'SUCCESS' ? 'rgba(0, 255, 0, 0.1)' : 'rgba(255, 0, 0, 0.1)',
                      color: row.status === 'SUCCESS' ? '#4caf50' : '#f44336'
                    }}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default FinanceArchiveTab;
