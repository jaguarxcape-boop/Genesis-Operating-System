import React, { useState, useEffect } from 'react';
import { apiGet } from '../../../../api/auth/client';
import { PieChart, CheckCircle2, Clock } from 'lucide-react';
import '../../AdminFinance.css';
import './Payments.css';

export default function SettlementReports() {
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchSettlements();
  }, []);

  const fetchSettlements = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/finance/settlements/');
      setSettlements(res.results || res.data || (Array.isArray(res) ? res : []));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="gateway-dashboard">
      <div className="gateway-header">
        <div>
          <h1 className="gateway-header-title">
            <PieChart className="text-indigo-400" /> Settlement Reports
          </h1>
          <p className="gateway-header-subtitle">Review payouts and platform revenue sharing</p>
        </div>
      </div>

      <div className="payments-card">
        <div className="payments-table-container">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Provider</th>
                <th>Amount Settled</th>
                <th>Status</th>
                <th style={{textAlign: 'right'}}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>Loading...</td></tr>
              ) : settlements.length === 0 ? (
                <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>No settlements found</td></tr>
              ) : (
                settlements.map(set => (
                  <tr key={set.id}>
                    <td>{new Date(set.settlement_date).toLocaleDateString()}</td>
                    <td className="font-mono">{set.settlement_reference}</td>
                    <td>{set.provider}</td>
                    <td style={{fontWeight: 500}} className="text-emerald">GHS {parseFloat(set.amount).toFixed(2)}</td>
                    <td>
                      {set.status === 'COMPLETED' ? 
                        <span className="badge-active"><CheckCircle2 size={12}/> Completed</span> : 
                        <span className="badge-default"><Clock size={12}/> Pending</span>
                      }
                    </td>
                    <td style={{textAlign: 'right'}}>
                      <button className="btn-secondary" style={{padding: '0.25rem 0.75rem', fontSize: '0.8rem'}}>
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
