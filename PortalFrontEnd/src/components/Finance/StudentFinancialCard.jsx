import React from 'react';
import './StudentFinancialCard.css';

const StudentFinancialCard = ({ data, isLoading, error }) => {
  if (isLoading) {
    return <div className="student-financial-card loading">Loading financial profile...</div>;
  }

  if (error) {
    return <div className="student-financial-card error">Error: {error}</div>;
  }

  if (!data) {
    return null;
  }

  const {
    student_name,
    admission_number,
    account_number,
    financial_status,
    outstanding_balance,
    credit_balance,
    financial_hold,
  } = data;

  const isDebt = parseFloat(outstanding_balance) > 0;
  const hasCredit = parseFloat(credit_balance) > 0;

  return (
    <div className="student-financial-card">
      <div className="sfc-header">
        <h3>Financial Identity</h3>
        <span className={`sfc-status ${financial_status.toLowerCase()}`}>
          {financial_status.replace('_', ' ')}
        </span>
      </div>

      {financial_hold && (
        <div className="sfc-alert">
          <i className="fas fa-exclamation-triangle"></i>
          <span>Financial Hold Active</span>
        </div>
      )}

      <div className="sfc-grid">
        <div className="sfc-row">
          <span className="sfc-label">Student</span>
          <span className="sfc-value">{student_name} ({admission_number})</span>
        </div>
        <div className="sfc-row">
          <span className="sfc-label">Account No.</span>
          <span className="sfc-value font-mono">{account_number}</span>
        </div>
      </div>

      <div className="sfc-balances">
        <div className="sfc-balance-box">
          <span className="sfc-balance-label">Outstanding Balance</span>
          <span className={`sfc-balance-value ${isDebt ? 'debt' : 'clear'}`}>
            GHS {parseFloat(outstanding_balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
        </div>
        <div className="sfc-balance-box">
          <span className="sfc-balance-label">Credit Balance</span>
          <span className={`sfc-balance-value ${hasCredit ? 'credit' : ''}`}>
            GHS {parseFloat(credit_balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
        </div>
      </div>
    </div>
  );
};

export default StudentFinancialCard;
