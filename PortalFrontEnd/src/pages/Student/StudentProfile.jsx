import React, { useEffect, useState } from 'react';
import { fetchStudentProfile, updateGuardianEmail } from '../../api/student/profile';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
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

  const navigate = useNavigate();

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
      <button onClick={() => window.location.reload()} className="btn-secondary">Retry</button>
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
      
      // Update local state
      setProfile(prev => ({
        ...prev,
        student: {
          ...prev.student,
          guardian_email: newGuardianEmail
        }
      }));
      
      setIsEditingEmail(false);
      showPremiumNotification('success', 'Guardian email updated successfully.');
    } catch (err) {
      console.error(err);
      showPremiumNotification('error', err.response?.data?.detail || 'Failed to update email.');
    } finally {
      setIsSavingEmail(false);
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
            <p className="card-subtitle">Your current form, department, and assigned class teacher.</p>
          </div>
          <div className="card-body">
            <div className="data-row">
              <span className="label">Form</span>
              <span className="value">{current_enrollment?.form || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Department</span>
              <span className="value">{current_enrollment?.department || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Academic Year</span>
              <span className="value">{active_year || 'N/A'}</span>
            </div>
            <div className="data-row">
              <span className="label">Class Teacher</span>
              <span className="value">{form_teacher?.name || 'Not assigned'}</span>
            </div>
          </div>
        </div>

        {/* Contact & Guardian */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Contact & Guardian</h3>
            <p className="card-subtitle">Reachable contact details on record.</p>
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
              <span className="value" style={isEditingEmail ? { width: '100%', maxWidth: '300px' } : {}}>
                {isEditingEmail ? (
                  <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
                    <input 
                      type="email" 
                      value={newGuardianEmail}
                      onChange={(e) => setNewGuardianEmail(e.target.value)}
                      placeholder="Enter parent email"
                      style={{ flexGrow: 1, padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.875rem' }}
                      disabled={isSavingEmail}
                    />
                    <button 
                      onClick={handleSaveEmail} 
                      disabled={isSavingEmail}
                      style={{ padding: '0.5rem 1rem', backgroundColor: '#0ea5e9', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.875rem' }}
                    >
                      {isSavingEmail ? '...' : 'Save'}
                    </button>
                    <button 
                      onClick={() => setIsEditingEmail(false)} 
                      disabled={isSavingEmail}
                      style={{ padding: '0.5rem 1rem', backgroundColor: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer', fontSize: '0.875rem' }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span>{student?.guardian_email || 'Not provided'}</span>
                    <button 
                      onClick={handleEditEmailClick}
                      style={{ background: 'none', border: 'none', color: '#0ea5e9', cursor: 'pointer', fontSize: '0.875rem', padding: '0' }}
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
              <span className="label">Date of Birth</span>
              <span className="value">{student?.date_of_birth ? new Date(student.date_of_birth).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'}</span>
            </div>
            <div className="data-row">
              <span className="label">Gender</span>
              <span className="value">{student?.gender || '—'}</span>
            </div>
            <div className="data-row">
              <span className="label">Nationality</span>
              <span className="value">{student?.nationality || '—'}</span>
            </div>
            <div className="data-row">
              <span className="label">Religion</span>
              <span className="value">{student?.religion || '—'}</span>
            </div>
          </div>
        </div>

        {/* Attendance Snapshot */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Attendance Snapshot</h3>
            <p className="card-subtitle">Current term attendance summary.</p>
          </div>
          <div className="card-body">
            <div className="data-row">
              <span className="label">Attendance Rate</span>
              <span className="value highlight">{attendance_summary?.rate || 0}%</span>
            </div>
            <div className="data-row">
              <span className="label">Present Days</span>
              <span className="value">{attendance_summary?.present || 0}</span>
            </div>
            <div className="data-row">
              <span className="label">Late Days</span>
              <span className="value">{attendance_summary?.late || 0}</span>
            </div>
            <div className="data-row">
              <span className="label">Absent Days</span>
              <span className="value">{attendance_summary?.absent || 0}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="profile-footer-actions">
        <button className="btn-action-primary" onClick={() => navigate(PATHS.STUDENT.GRADES)}>View Grades</button>
      </div>

      <footer className="portal-footer">
        <p>© {new Date().getFullYear()} {student?.school_name || 'Genesis Operating System'}. Institutional Excellence.</p>
      </footer>
    </div>
  );
}

