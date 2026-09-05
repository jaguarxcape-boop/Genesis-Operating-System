import React, { useEffect, useState } from 'react';
import { 
  fetchStudentProfile, 
  updateGuardianEmail, 
  requestGuardianEmailVerification, 
  verifyGuardianEmailOTP 
} from '../../api/student/profile';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useAuthStore } from '../../store/authStore';
import { 
  ShieldCheck, 
  AlertTriangle, 
  Send, 
  RefreshCw, 
  X, 
  CheckCircle2, 
  Mail, 
  KeyRound 
} from 'lucide-react';
import './StudentProfile.css';

export default function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Email Editing State
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [newGuardianEmail, setNewGuardianEmail] = useState('');
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const { showPremiumNotification } = usePremiumNotification();

  // Email Verification State
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [verificationOtp, setVerificationOtp] = useState('');
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  // Subscription Plan Data
  const user = useAuthStore(state => state.user);
  const planName = user?.subscription_plan_name || 'No Plan';
  const features = user?.subscription_features_detailed || [];

  const navigate = useNavigate();

  useEffect(() => {
    let timer;
    if (resendCountdown > 0) {
      timer = setTimeout(() => setResendCountdown(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  useEffect(() => {
    fetchStudentProfile()
      .then(data => {
        setProfile(data);
      })
      .catch(err => {
        console.error('Failed to fetch profile:', err);
        setError('Could not load profile data. Please try again later.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="profile-loading-container">
      <div className="spinner"></div>
      <p>Fetching your school records...</p>
    </div>
  );

  if (error) return (
    <div className="profile-error-container">
      <div className="error-icon">⚠️</div>
      <p>{error}</p>
      <button onClick={() => window.location.reload()} className="neu-button">Retry</button>
    </div>
  );

  const { student, current_enrollment, form_teacher, attendance_summary, enrollment_history, active_year } = profile || {};

  const handleEditEmailClick = () => {
    setNewGuardianEmail(student?.guardian_email || '');
    setIsEditingEmail(true);
  };

  const handleSaveEmail = async () => {
    try {
      setIsSavingEmail(true);
      await updateGuardianEmail(newGuardianEmail);
      
      // Update local state - changing email resets verification
      setProfile(prev => ({
        ...prev,
        student: {
          ...prev.student,
          guardian_email: newGuardianEmail,
          is_guardian_email_verified: false
        }
      }));
      
      setIsEditingEmail(false);
      showPremiumNotification('success', 'Guardian email updated. Please verify the new address.');
    } catch (err) {
      console.error(err);
      showPremiumNotification('error', err.response?.data?.detail || 'Failed to update email.');
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleStartVerification = async () => {
    if (!student?.guardian_email) {
      showPremiumNotification('error', 'Please enter a guardian email first.');
      return;
    }
    setIsRequestingOtp(true);
    try {
      await requestGuardianEmailVerification();
      setShowVerifyModal(true);
      setVerificationOtp('');
      setResendCountdown(60);
      showPremiumNotification('success', `Verification code sent to ${student.guardian_email}`);
    } catch (err) {
      showPremiumNotification('error', err?.data?.detail || err?.message || 'Failed to send verification email.');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || isRequestingOtp) return;
    setIsRequestingOtp(true);
    try {
      await requestGuardianEmailVerification();
      setResendCountdown(60);
      showPremiumNotification('success', 'A new verification code has been dispatched.');
    } catch (err) {
      showPremiumNotification('error', err?.data?.detail || err?.message || 'Failed to resend code.');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleConfirmOtp = async () => {
    const cleanOtp = verificationOtp.trim();
    if (cleanOtp.length !== 6) {
      showPremiumNotification('error', 'Please enter a valid 6-digit code.');
      return;
    }
    setIsVerifyingOtp(true);
    try {
      await verifyGuardianEmailOTP(cleanOtp);
      setProfile(prev => ({
        ...prev,
        student: {
          ...prev.student,
          is_guardian_email_verified: true
        }
      }));
      setShowVerifyModal(false);
      showPremiumNotification('success', 'Guardian email verified successfully!');
    } catch (err) {
      showPremiumNotification('error', err?.data?.detail || err?.message || 'Invalid or expired verification code.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <div className="student-profile">
      {/* Hero Section */}
      <div className="profile-hero">
        <div className="hero-content">
          <div className="hero-info-tag">MY PROFILE</div>
          <h1>{student?.full_name}</h1>
          <div className="profile-id">Admission number: {student?.admission_number}.</div>
        </div>
      </div>

      <div className="profile-grid">
        {/* Academic Placement */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Academic Placement</h3>
            <p className="card-subtitle">Your current official academic positioning in the school.</p>
          </div>
          <div className="card-body">
            <div className="data-row">
              <span className="label">Current Class / Form</span>
              <span className="value u-font-bold text-primary">{current_enrollment?.form || 'Unassigned'}</span>
            </div>
            <div className="data-row">
              <span className="label">Academic Program</span>
              <span className="value">{current_enrollment?.department || 'General'}</span>
            </div>
            <div className="data-row">
              <span className="label">Form Master / Class Tutor</span>
              <span className="value">{form_teacher?.name || 'Unassigned'}</span>
            </div>
            <div className="data-row">
              <span className="label">Current Term</span>
              <span className="value">{profile?.active_term || 'Term 1'} ({profile?.active_year || 'Current Academic Year'})</span>
            </div>
          </div>
        </div>

        {/* Contact & Parent Info */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Contact &amp; Guardian Info</h3>
            <p className="card-subtitle">Registered contact and emergency details.</p>
          </div>
          <div className="card-body">
             <div className="data-row">
              <span className="label">Institutional Handle (@)</span>
              <span className="value">@{student?.username_handle || '—'}</span>
            </div>
            <div className="data-row u-border-t u-border-white-5 u-pt-2 u-mt-2">
              <span className="label">Email</span>
              <span className="value">{student?.email || 'Not provided'}</span>
            </div>
            <div className="data-row">
              <span className="label">Residential Address</span>
              <span className="value">{student?.residential_address || 'Not provided'}</span>
            </div>
            <div className="data-row">
              <span className="label">Guardian</span>
              <span className="value">{student?.guardian_name || '—'}</span>
            </div>
            <div className="data-row">
              <span className="label">Guardian Phone</span>
              <span className="value">{student?.guardian_phone || '—'}</span>
            </div>
            <div className="data-row" style={isEditingEmail ? { alignItems: 'flex-start' } : {}}>
              <span className="label" style={isEditingEmail ? { marginTop: '0.25rem' } : {}}>Guardian Email</span>
              <span className="value" style={isEditingEmail ? { width: '100%', maxWidth: '340px' } : {}}>
                {isEditingEmail ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', width: '100%' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                      <input 
                        type="email" 
                        value={newGuardianEmail}
                        onChange={(e) => setNewGuardianEmail(e.target.value)}
                        placeholder="Enter parent email"
                        style={{ flexGrow: 1, padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.875rem' }}
                        disabled={isSavingEmail}
                      />
                      <button 
                        onClick={handleSaveEmail} 
                        disabled={isSavingEmail}
                        style={{ padding: '0.5rem 1rem', backgroundColor: '#0ea5e9', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600 }}
                      >
                        {isSavingEmail ? '...' : 'Save'}
                      </button>
                      <button 
                        onClick={() => setIsEditingEmail(false)} 
                        disabled={isSavingEmail}
                        style={{ padding: '0.5rem 1rem', backgroundColor: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '0.875rem' }}
                      >
                        Cancel
                      </button>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#f59e0b' }}>
                      ⚠️ Changing this address will require verification before attendance alerts can be sent.
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span>{student?.guardian_email || 'Not provided'}</span>
                    
                    {student?.guardian_email && (
                      student?.is_guardian_email_verified ? (
                        <span className="email-verify-badge verified">
                          <ShieldCheck size={13} /> Verified
                        </span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="email-verify-badge unverified">
                            <AlertTriangle size={12} /> Unverified
                          </span>
                          <button
                            type="button"
                            className="btn-verify-now"
                            onClick={handleStartVerification}
                            disabled={isRequestingOtp}
                          >
                            <Mail size={12} />
                            {isRequestingOtp ? 'Sending...' : 'Verify Now'}
                          </button>
                        </div>
                      )
                    )}

                    <button 
                      onClick={handleEditEmailClick}
                      style={{ background: 'none', border: 'none', color: '#0ea5e9', cursor: 'pointer', fontSize: '0.82rem', padding: '0', textDecoration: 'underline' }}
                    >
                      Edit
                    </button>
                  </div>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Personal Details</h3>
            <p className="card-subtitle">Key personal information for your school record.</p>
          </div>
          <div className="card-body">
            <div className="data-row">
              <span className="label">Gender</span>
              <span className="value">{student?.gender || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Nationality</span>
              <span className="value">{student?.nationality || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Religion</span>
              <span className="value">{student?.religion || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Admission Date</span>
              <span className="value">{student?.admission_date || 'N/A'}</span>
            </div>
          </div>
        </div>

        {/* Attendance Summary */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Attendance Overview</h3>
            <p className="card-subtitle">Your attendance metrics for this term.</p>
          </div>
          <div className="card-body">
            <div className="data-row">
              <span className="label">Days Present</span>
              <span className="value u-font-bold text-success">{attendance_summary?.present || 0}</span>
            </div>
            <div className="data-row">
              <span className="label">Days Absent</span>
              <span className="value u-font-bold text-danger">{attendance_summary?.absent || 0}</span>
            </div>
            <div className="data-row">
              <span className="label">Days Late</span>
              <span className="value u-font-bold text-warning">{attendance_summary?.late || 0}</span>
            </div>
            <div className="data-row u-border-t u-border-white-5 u-pt-2 u-mt-2">
              <span className="label">Overall Attendance Rate</span>
              <span className="value u-font-bold">{attendance_summary?.rate ? `${attendance_summary.rate}%` : '100%'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Guardian Email Verification Modal */}
      {showVerifyModal && (
        <div className="verify-modal-overlay">
          <div className="verify-modal-box">
            <button
              type="button"
              onClick={() => setShowVerifyModal(false)}
              disabled={isVerifyingOtp}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
                <KeyRound size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  Verify Guardian Email
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                  Securing automated attendance updates
                </span>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              A 6-digit confirmation code and a 1-click verification link were sent to:
              <br />
              <strong style={{ color: '#0284c7' }}>{student?.guardian_email}</strong>
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Enter 6-Digit Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={verificationOtp}
                onChange={(e) => setVerificationOtp(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="••••••"
                className="otp-input-large"
                autoFocus
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>
                {resendCountdown > 0 ? (
                  `Resend code in ${resendCountdown}s`
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isRequestingOtp}
                    style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', padding: 0, textDecoration: 'underline', fontWeight: 600 }}
                  >
                    Resend Code
                  </button>
                )}
              </span>
              <span style={{ color: 'var(--color-text-muted)', fontSize: '0.72rem' }}>
                Valid for 30 minutes
              </span>
            </div>

            <div style={{ background: 'rgba(2, 132, 199, 0.08)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.75rem', color: 'var(--color-text-secondary)', lineHeight: 1.4 }}>
              💡 <strong>Tip:</strong> Your guardian can also simply click the direct confirmation button sent to their email inbox.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setShowVerifyModal(false)}
                disabled={isVerifyingOtp}
                style={{ padding: '8px 16px', background: 'transparent', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-secondary)', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleConfirmOtp}
                disabled={isVerifyingOtp || verificationOtp.trim().length !== 6}
                style={{
                  padding: '8px 20px',
                  background: (isVerifyingOtp || verificationOtp.trim().length !== 6) ? '#64748b' : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: (isVerifyingOtp || verificationOtp.trim().length !== 6) ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
                }}
              >
                {isVerifyingOtp ? 'Verifying...' : 'Verify Code'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
