import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, ArrowRight, RefreshCw, CheckCircle2 } from 'lucide-react';
import { publicVerifyGuardianEmail } from '../../api/student/profile';
import { PATHS } from '../../routes/paths';
import useTenantStore from '../../store/tenantStore';
import './Login.css';

export default function VerifyGuardianEmail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const schoolName = useTenantStore(state => state.schoolName);

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!token) {
      setError('No verification token provided. Please check the link in your email.');
      setLoading(false);
      return;
    }

    publicVerifyGuardianEmail(token)
      .then(res => {
        setData(res);
        setSuccess(true);
      })
      .catch(err => {
        console.error('Verification error:', err);
        setError(err?.data?.detail || err?.message || 'Verification link is invalid or has expired.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="login-container" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div className="login-card" style={{ maxWidth: '480px', width: '100%', padding: '36px 28px', textAlign: 'center' }}>
        
        {loading ? (
          <div style={{ padding: '40px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <RefreshCw size={36} className="spinning text-primary" style={{ color: '#0284c7' }} />
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Verifying Guardian Email...</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              Please wait while we confirm your email address with the school registry.
            </p>
          </div>
        ) : success ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <ShieldCheck size={36} />
            </div>

            <div>
              <h2 style={{ margin: '0 0 6px 0', fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>
                Email Verified Successfully!
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Official Confirmation
              </span>
            </div>

            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
              Thank you! The email address <strong style={{ color: '#0284c7' }}>{data?.guardian_email}</strong> is now verified for <strong>{data?.student_name}</strong> at <strong>{data?.school_name || schoolName || 'Genesis OS'}</strong>.
            </p>

            <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '12px', padding: '14px', width: '100%', boxSizing: 'border-box', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#10b981', marginBottom: '4px' }}>
                <CheckCircle2 size={16} /> Active Alerts Enabled
              </div>
              You will now automatically receive daily attendance updates, emergency notices, and term academic reports directly in your inbox.
            </div>

            <button
              type="button"
              onClick={() => navigate(PATHS.LOGIN)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#fff',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '12px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)'
              }}
            >
              <span>Go to Portal Login</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(244, 63, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f43f5e' }}>
              <AlertTriangle size={36} />
            </div>

            <div>
              <h2 style={{ margin: '0 0 6px 0', fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>
                Verification Failed
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#f43f5e', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Link Invalid or Expired
              </span>
            </div>

            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              {error}
            </p>

            <div style={{ background: 'rgba(244, 63, 94, 0.08)', border: '1px solid rgba(244, 63, 94, 0.25)', borderRadius: '12px', padding: '14px', width: '100%', boxSizing: 'border-box', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              💡 <strong>How to resolve:</strong> Please log in to your ward's student portal and click <strong>Verify Now</strong> under the Profile section to request a fresh confirmation link or enter a 6-digit code.
            </div>

            <button
              type="button"
              onClick={() => navigate(PATHS.LOGIN)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '10px',
                background: 'var(--color-surface-soft, #334155)',
                color: 'var(--color-text-primary, #fff)',
                border: '1px solid var(--color-border)',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '12px'
              }}
            >
              <span>Return to Login</span>
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
