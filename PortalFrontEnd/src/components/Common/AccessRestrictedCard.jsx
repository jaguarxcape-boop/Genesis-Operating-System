import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Wallet, ArrowRight, ArrowLeft } from 'lucide-react';
import { PATHS } from '../../routes/paths';
import './AccessRestrictedCard.css';

export default function AccessRestrictedCard({
  title = "Access Restricted",
  message = "Your results are withheld due to outstanding fee arrears. Please settle your account to view your records.",
  balance,
  onBack,
  showBack = true,
  financePath = PATHS.STUDENT.FINANCE,
  hint = "Payments made online are verified instantly — your access will unlock automatically once settled."
}) {
  const navigate = useNavigate();

  return (
    <div className="access-restricted-container">
      <div className="access-restricted-card">
        <div className="restricted-icon-shield">
          <Lock className="restricted-lock-icon" size={26} />
        </div>

        <h2 className="restricted-title">{title}</h2>

        <p className="restricted-message">{message}</p>

        {balance !== undefined && balance !== null && (
          <div className="restricted-arrears-box">
            <span className="arrears-box-label">Outstanding Arrears</span>
            <span className="arrears-box-amount">GH₵{Math.abs(balance).toFixed(2)}</span>
          </div>
        )}

        <div className="restricted-cta-group">
          {financePath && (
            <Link to={financePath} className="btn-restricted-pay">
              <Wallet size={16} />
              <span>Go to Fees &amp; Clear Arrears</span>
              <ArrowRight size={16} />
            </Link>
          )}

          {showBack && (
            <button 
              type="button" 
              onClick={onBack || (() => navigate(-1))} 
              className="btn-restricted-back"
            >
              <ArrowLeft size={16} />
              <span>Go Back</span>
            </button>
          )}
        </div>

        {hint && <p className="restricted-hint-text">{hint}</p>}
      </div>
    </div>
  );
}

