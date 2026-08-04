import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, Download, Printer, Filter, ChevronDown, CheckCircle, 
  AlertCircle, CreditCard, PlusCircle, Calendar, RefreshCw 
} from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import { apiGet } from '../../../api/auth/client';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { API_BASE_URL } from '../../../api/config';
import PrintableStatementOfAccount from './PrintableStatementOfAccount';
import './StudentLedger.css';

export default function StudentLedger() {
  const { admissionNumber } = useParams();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();
  
  const [loading, setLoading] = useState(true);
  const [ledgerData, setLedgerData] = useState(null);
  const [viewMode, setViewMode] = useState('statement'); // 'statement', 'ledger', 'timeline'
  const [filters, setFilters] = useState({
    academic_year: '',
    term: '',
    payment_method: '',
    fee_category: ''
  });

  const fetchLedger = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (filters.academic_year) queryParams.append('academic_year', filters.academic_year);
      if (filters.term) queryParams.append('term', filters.term);
      if (filters.payment_method) queryParams.append('payment_method', filters.payment_method);
      if (filters.fee_category) queryParams.append('fee_category', filters.fee_category);
      
      const res = await apiGet(`/finance/ledgers/${encodeURIComponent(admissionNumber)}/statement/?${queryParams.toString()}`);
      if (res && !res.error) {
        setLedgerData(res);
      } else {
        notify('error', 'Ledger Error', res?.error || 'Failed to load student ledger');
      }
    } catch (err) {
      console.error(err);
      notify('error', 'Network Error', 'Could not connect to finance server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (admissionNumber) {
      fetchLedger();
    }
  }, [admissionNumber, filters]);

  const handlePrint = () => {
    window.print();
  };

  if (loading && !ledgerData) {
    return (
      <div className="student-ledger-container" style={{ display: 'flex', justifyContent: 'center', padding: '5rem' }}>
        <RefreshCw className="animate-spin text-slate-400" size={32} />
      </div>
    );
  }

  if (!ledgerData) {
    return (
      <div className="student-ledger-container text-center">
        <h2 className="text-xl text-slate-300">Ledger not found for {admissionNumber}</h2>
        <PremiumButton onClick={() => navigate(-1)} style={{ marginTop: '1rem' }}>Go Back</PremiumButton>
      </div>
    );
  }

  const { summary, ledger, student_name, currency } = ledgerData;

  return (
    <>
      <PrintableStatementOfAccount ledgerData={ledgerData} />
      <div className="student-ledger-container hide-on-print">
      <div className="ledger-header">
        <div>
          <button className="text-slate-400 hover:text-white mb-2 flex items-center gap-2" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} /> Back to Student Profile
          </button>
          <h1>Statement of Account</h1>
          <p>{student_name} ({admissionNumber})</p>
        </div>
        <div className="ledger-actions hide-on-print">
          <PremiumButton variant="secondary" onClick={handlePrint}><Printer size={16} /> Print</PremiumButton>
          <PremiumButton variant="primary"><Download size={16} /> Export PDF</PremiumButton>
        </div>
      </div>

      <div className="ledger-summary-panel">
        <div className="summary-card">
          <div className="summary-card-title">Total Charges</div>
          <div className="summary-card-value">{currency} {summary.total_charges.toFixed(2)}</div>
        </div>
        <div className="summary-card">
          <div className="summary-card-title">Total Payments</div>
          <div className="summary-card-value highlight-green">{currency} {summary.total_payments.toFixed(2)}</div>
        </div>
        <div className="summary-card">
          <div className="summary-card-title">Scholarships & Adj.</div>
          <div className="summary-card-value">{currency} {summary.total_adjustments.toFixed(2)}</div>
        </div>
        <div className="summary-card">
          <div className="summary-card-title">Outstanding Balance</div>
          <div className={`summary-card-value ${summary.current_outstanding > 0 ? 'highlight-red' : ''}`}>
            {currency} {summary.current_outstanding.toFixed(2)}
          </div>
        </div>
      </div>

      <div className="ledger-controls hide-on-print">
        <div className="ledger-view-toggles">
          <button className={`view-toggle-btn ${viewMode === 'statement' ? 'active' : ''}`} onClick={() => setViewMode('statement')}>Statement</button>
          <button className={`view-toggle-btn ${viewMode === 'ledger' ? 'active' : ''}`} onClick={() => setViewMode('ledger')}>Detailed Ledger</button>
          <button className={`view-toggle-btn ${viewMode === 'timeline' ? 'active' : ''}`} onClick={() => setViewMode('timeline')}>Timeline</button>
        </div>
        <div className="flex gap-4">
          <div className="relative">
            <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select 
              className="bg-slate-800 border border-slate-700 text-slate-300 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full pl-10 p-2.5"
              value={filters.payment_method}
              onChange={(e) => setFilters({...filters, payment_method: e.target.value})}
            >
              <option value="">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
        </div>
      </div>

      {(viewMode === 'statement' || viewMode === 'ledger') && (
        <div className="ledger-table-container">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                {viewMode === 'ledger' && <th>Ref No.</th>}
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Charge (Dr)</th>
                <th style={{ textAlign: 'right' }}>Payment (Cr)</th>
                <th style={{ textAlign: 'right' }}>Balance</th>
                {viewMode === 'ledger' && <th>Method</th>}
                {viewMode === 'ledger' && <th>Status</th>}
              </tr>
            </thead>
            <tbody>
              {ledger.map((entry, idx) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.date).toLocaleDateString()}</td>
                  {viewMode === 'ledger' && <td className="text-slate-400 font-mono text-xs">{entry.ref_no}</td>}
                  <td>
                    <div>{entry.description}</div>
                    {viewMode === 'statement' && entry.type === 'PAYMENT' && <div className="text-xs text-slate-500">{entry.method}</div>}
                  </td>
                  <td style={{ textAlign: 'right' }} className="amount-debit">
                    {entry.debit > 0 ? entry.debit.toFixed(2) : '-'}
                  </td>
                  <td style={{ textAlign: 'right' }} className="amount-credit">
                    {entry.credit > 0 ? entry.credit.toFixed(2) : '-'}
                  </td>
                  <td style={{ textAlign: 'right' }} className="amount-balance">
                    {entry.balance.toFixed(2)}
                  </td>
                  {viewMode === 'ledger' && <td className="text-xs text-slate-400">{entry.method}</td>}
                  {viewMode === 'ledger' && (
                    <td>
                      <span className={`status-badge ${entry.status === 'COMPLETED' || entry.status === 'PAID' ? 'status-completed' : (entry.status === 'APPLIED' ? 'status-applied' : 'status-pending')}`}>
                        {entry.status}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={viewMode === 'ledger' ? 8 : 5} className="text-center py-8 text-slate-500">
                    No financial history found for this student.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {viewMode === 'timeline' && (
        <div className="timeline-container">
          {ledger.map((entry, idx) => (
            <div className="timeline-item" key={entry.id}>
              <div className={`timeline-icon type-${entry.type.toLowerCase()}`}>
                {entry.type === 'CHARGE' && <PlusCircle size={16} />}
                {entry.type === 'PAYMENT' && <CreditCard size={16} />}
                {entry.type === 'ADJUSTMENT' && <CheckCircle size={16} />}
              </div>
              <div className="timeline-content">
                <div className="timeline-header">
                  <div className="timeline-title">{entry.type === 'CHARGE' ? 'Fee Invoiced' : (entry.type === 'PAYMENT' ? 'Payment Received' : 'Adjustment Applied')}</div>
                  <div className="timeline-date">{new Date(entry.date).toLocaleDateString()}</div>
                </div>
                <div className="text-slate-300 mb-2">{entry.description}</div>
                <div className={`timeline-amount ${entry.type === 'CHARGE' ? 'amount-debit' : 'amount-credit'}`}>
                  {currency} {entry.type === 'CHARGE' ? entry.debit.toFixed(2) : entry.credit.toFixed(2)}
                </div>
                <div className="timeline-balance">
                  <span>Balance After Transaction</span>
                  <span className="font-bold text-white">{currency} {entry.balance.toFixed(2)}</span>
                </div>
              </div>
            </div>
          ))}
          {ledger.length === 0 && (
             <div className="text-center py-8 text-slate-500">
             No financial history found for this student.
           </div>
          )}
        </div>
      )}
      </div>
    </>
  );
}
