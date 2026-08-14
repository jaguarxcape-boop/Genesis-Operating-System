import React, { useState, useEffect } from 'react';
import { apiGet } from '../../../../api/auth/client';
import { History, CheckCircle2, XCircle, FileJson } from 'lucide-react';
import '../../AdminFinance.css';
import './Payments.css';

export default function WebhookLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    try {
      const res = await apiGet('/finance/webhook-logs/');
      setLogs(res.results || res.data || (Array.isArray(res) ? res : []));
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
            <History className="text-indigo-400" /> Webhook Audit Logs
          </h1>
          <p className="gateway-header-subtitle">Review incoming webhook events from payment gateways</p>
        </div>
      </div>

      <div className="payments-card">
        <div className="payments-table-container">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Provider</th>
                <th>Event Type</th>
                <th>Event ID</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" style={{textAlign: 'center', padding: '2rem'}}>Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan="5" style={{textAlign: 'center', padding: '2rem'}}>No webhooks recorded</td></tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id}>
                    <td>{new Date(log.created_at).toLocaleString()}</td>
                    <td>{log.provider}</td>
                    <td className="font-mono">{log.event_type}</td>
                    <td className="font-mono text-slate">{log.event_id}</td>
                    <td>
                      {log.processed_successfully ? (
                        <span className="text-emerald flex items-center gap-1" style={{display: 'flex', alignItems: 'center', gap: '0.25rem'}}><CheckCircle2 size={14}/> Processed</span>
                      ) : (
                        <span className="text-red flex items-center gap-1" style={{display: 'flex', alignItems: 'center', gap: '0.25rem'}} title={log.error_message}><XCircle size={14}/> Failed</span>
                      )}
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
