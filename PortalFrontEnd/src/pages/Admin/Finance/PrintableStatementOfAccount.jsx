import React from 'react';
import { QrCode } from 'lucide-react';
import '../AdminFinance.css';
import './StudentLedger.css';

export default function PrintableStatementOfAccount({ ledgerData }) {
  if (!ledgerData) return null;

  const {
    student_name,
    admission_number,
    currency,
    school_info,
    student_info,
    outstanding_charges = [],
    ledger = [],
    summary,
    account_number
  } = ledgerData;

  const today = new Date();
  const generatedDate = today.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const generatedTime = today.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  
  // Enterprise-grade Verification ID
  const statementId = `SOA-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${(admission_number || '').replace(/\//g, '')}`;
  
  const formatCurrency = (amount) => {
    return `${currency} ${parseFloat(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="printable-soa enterprise-soa">
      
      {/* 1. Professional Header */}
      <div className="soa-header-enterprise">
        <div className="soa-header-top">
          <div className="soa-branding-block">
            {school_info?.logo ? (
              <img src={school_info.logo} alt="School Logo" className="soa-logo-enterprise" />
            ) : (
              <div className="soa-logo-placeholder-enterprise"></div>
            )}
            <div className="soa-school-contact-info">
              <h1 className="soa-school-name-enterprise">{school_info?.name || 'School Name'}</h1>
              <p>{school_info?.address || ''}</p>
              <p>Phone: {school_info?.phone || 'N/A'} | Email: {school_info?.email || 'N/A'}</p>
            </div>
          </div>
          
          <div className="soa-document-meta">
            <h2 className="soa-document-title-enterprise">STUDENT STATEMENT OF ACCOUNT</h2>
            <div className="soa-meta-grid">
              <span className="meta-label">Statement No:</span>
              <span className="meta-value">{statementId}</span>
              <span className="meta-label">Period:</span>
              <span className="meta-value">Current Term</span>
              <span className="meta-label">Generated On:</span>
              <span className="meta-value">{generatedDate}</span>
            </div>
          </div>
        </div>
      </div>

      <hr className="soa-divider" />

      {/* 2. Student Information (Two Columns) */}
      <div className="soa-student-info-grid">
        <div className="info-col">
          <div className="info-row"><span className="info-label">Student Name:</span> <span className="info-value"><strong>{student_name}</strong></span></div>
          <div className="info-row"><span className="info-label">Admission No:</span> <span className="info-value">{admission_number}</span></div>
          <div className="info-row"><span className="info-label">Student ID:</span> <span className="info-value">{account_number || 'N/A'}</span></div>
          <div className="info-row"><span className="info-label">Status:</span> <span className="info-value">{student_info?.status || 'Active'}</span></div>
        </div>
        <div className="info-col">
          <div className="info-row"><span className="info-label">Class:</span> <span className="info-value">{student_info?.class_name || 'N/A'}</span></div>
          <div className="info-row"><span className="info-label">Parent/Guardian:</span> <span className="info-value">{student_info?.parent_name || 'N/A'}</span></div>
          <div className="info-row"><span className="info-label">Academic Year:</span> <span className="info-value">Current</span></div>
          <div className="info-row"><span className="info-label">Term:</span> <span className="info-value">Active</span></div>
        </div>
      </div>

      {/* 3. Financial Summary Cards (KPIs) */}
      <div className="soa-kpi-container">
        <div className="soa-kpi-card">
          <span className="kpi-label">Total Charges</span>
          <span className="kpi-value">{formatCurrency(summary.total_charges)}</span>
        </div>
        <div className="soa-kpi-card">
          <span className="kpi-label">Total Payments</span>
          <span className="kpi-value">{formatCurrency(summary.total_payments)}</span>
        </div>
        <div className="soa-kpi-card">
          <span className="kpi-label">Total Adjustments</span>
          <span className="kpi-value">{formatCurrency(summary.total_adjustments)}</span>
        </div>
        <div className={`soa-kpi-card kpi-highlight ${summary.current_outstanding > 0 ? 'debt' : 'clear'}`}>
          <span className="kpi-label">Outstanding Balance</span>
          <span className="kpi-value">{formatCurrency(summary.current_outstanding)}</span>
        </div>
      </div>

      {/* 4. Transaction History */}
      <div className="soa-table-section">
        <h3 className="soa-section-heading">Transaction History</h3>
        <table className="soa-enterprise-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Reference No</th>
              <th>Transaction Type</th>
              <th>Description</th>
              <th className="text-right">Charges</th>
              <th className="text-right">Payments</th>
              <th className="text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {ledger.length === 0 ? (
              <tr><td colSpan="7" className="text-center empty-state">No transactions recorded for this period.</td></tr>
            ) : (
              ledger.map((entry, idx) => (
                <tr key={idx}>
                  <td>{new Date(entry.date).toLocaleDateString('en-GB')}</td>
                  <td>{entry.ref_no}</td>
                  <td>{entry.debit > 0 ? 'Charge' : entry.credit > 0 ? 'Payment' : 'Adjustment'}</td>
                  <td>{entry.description}</td>
                  <td className="text-right">{entry.debit > 0 ? formatCurrency(entry.debit) : '-'}</td>
                  <td className="text-right">{entry.credit > 0 ? formatCurrency(entry.credit) : '-'}</td>
                  <td className="text-right fw-bold">{formatCurrency(entry.balance)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Outstanding Charges Detailed Breakdown */}
      {outstanding_charges.length > 0 && (
        <div className="soa-table-section page-break-avoid">
          <h3 className="soa-section-heading">Outstanding Charges Breakdown</h3>
          <table className="soa-enterprise-table">
            <thead>
              <tr>
                <th>Fee Category</th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="text-right">Amount Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {outstanding_charges.map((charge, idx) => (
                <tr key={idx}>
                  <td>{charge.fee_category}</td>
                  <td>{charge.due_date ? new Date(charge.due_date).toLocaleDateString('en-GB') : '-'}</td>
                  <td><span className="status-pill">{charge.status}</span></td>
                  <td className="text-right fw-bold">{formatCurrency(charge.amount_due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. Payment Instructions & Payment Summary */}
      <div className="soa-bottom-instructions page-break-avoid">
        <div className="soa-instructions-box">
          <h4 className="instructions-title">Payment Instructions</h4>
          <p className="instructions-text">
            Parents and guardians are kindly requested to make all payments through the <strong>GenesisOs Parent/Ward Portal</strong> to ensure immediate receipting and automatic balance updates.
          </p>
          <p className="instructions-text">
            Please do not send cash directly with students. If you require assistance, contact the Finance Office.
          </p>
          <div className="instructions-balance">
            <span>Total Amount Due:</span>
            <span className="amount">{formatCurrency(summary.current_outstanding)}</span>
          </div>
        </div>

        <div className="soa-summary-box">
          <h4 className="instructions-title">Payment Summary</h4>
          <div className="summary-grid">
            <span className="sg-label">Total Paid:</span>
            <span className="sg-value">{formatCurrency(summary.total_payments)}</span>
            
            <span className="sg-label">Last Payment:</span>
            <span className="sg-value">{summary.last_payment_date ? new Date(summary.last_payment_date).toLocaleDateString('en-GB') : '-'}</span>
            
            <span className="sg-label">Current Status:</span>
            <span className="sg-value fw-bold">{summary.payment_status}</span>
          </div>
        </div>
      </div>

      {/* 8. Important Notes & 9. Verification Features */}
      <div className="soa-verification-section page-break-avoid">
        <div className="soa-notes-block">
          <h4>Important Notes</h4>
          <ul className="notes-list">
            <li>This statement is generated electronically and does not require a physical signature to be considered valid.</li>
            <li>Transactions reflect the financial records up to the generation date ({generatedDate}).</li>
            <li>For any discrepancies or queries regarding this statement, please contact the Finance Office immediately.</li>
          </ul>
        </div>
        <div className="soa-qr-block">
          <div className="qr-placeholder">
             <QrCode size={64} color="#475569" strokeWidth={1} />
          </div>
          <div className="qr-text">
            <span>Scan to Verify</span>
            <strong>ID: {statementId}</strong>
          </div>
        </div>
      </div>

      {/* 10. Footer */}
      <div className="soa-enterprise-footer">
        <div className="footer-col">
          Generated By: Finance Office
        </div>
        <div className="footer-col text-center">
          Printed: {generatedDate} at {generatedTime}
        </div>
        <div className="footer-col text-right brand-col">
          <strong>GenesisOs</strong> Finance Platform
        </div>
      </div>
    </div>
  );
}
