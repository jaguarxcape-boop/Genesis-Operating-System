import React, { useEffect, useState } from 'react';
import { fetchStudentProfile, updateStudentProfile } from '../../api/student/profile';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './StudentProfile.css';

export default function StudentProfile() {
  const { notify } = usePremiumNotification();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
   const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({});
  const navigate = useNavigate();

   useEffect(() => {
    fetchStudentProfile()
      .then(data => {
        setProfile(data);
        // Initialize form data with flat structure for easier binding
        setFormData({
          first_name: data.student?.first_name || '',
          last_name: data.student?.last_name || '',
          other_names: data.student?.other_names || '',
          username: data.student?.username || '',
          email: data.student?.email || '',
          residential_address: data.student?.residential_address || '',
          guardian_name: data.student?.guardian_name || '',
          guardian_phone: data.student?.guardian_phone || ''
        });
      })
      .catch(err => {
        console.error('Failed to fetch profile:', err);
        setError('Could not load profile data. Please try again later.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      await updateStudentProfile(formData);
      // Refresh profile state
      const updated = await fetchStudentProfile();
      setProfile(updated);
      setEditMode(false);
      notify('Profile metrics updated successfully!', 'success');
    } catch (err) {
      notify(err.message || 'Failed to update profile.', 'error');
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="student-profile">
      {/* Hero Section */}
      <div className="profile-hero">
        <div className="hero-content">
          <div className="hero-info-tag">MY PROFILE</div>
           {editMode ? (
            <div className="edit-name-flow">
              <input name="first_name" value={formData.first_name} onChange={handleInputChange} placeholder="First Name" className="hero-input" />
              <input name="last_name" value={formData.last_name} onChange={handleInputChange} placeholder="Last Name" className="hero-input" />
            </div>
          ) : (
            <h1>{student?.full_name}</h1>
          )}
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
              {editMode ? (
                <input name="username" value={formData.username} onChange={handleInputChange} className="profile-input-sm" />
              ) : (
                <span className="value">@{student?.username || '—'}</span>
              )}
            </div>
            <div className="data-row u-border-t u-border-white-5 u-pt-2 u-mt-2">
              <span className="label">Email</span>
              {editMode ? (
                <input name="email" value={formData.email} onChange={handleInputChange} className="profile-input-sm" />
              ) : (
                <span className="value">{student?.email || 'Not provided'}</span>
              )}
            </div>
            <div className="data-row">
              <span className="label">Residential Address</span>
              {editMode ? (
                <input name="residential_address" value={formData.residential_address} onChange={handleInputChange} className="profile-input-sm" />
              ) : (
                <span className="value">{student?.residential_address || 'Not provided'}</span>
              )}
            </div>
            <div className="data-row">
              <span className="label">Guardian</span>
              {editMode ? (
                <input name="guardian_name" value={formData.guardian_name} onChange={handleInputChange} className="profile-input-sm" />
              ) : (
                <span className="value">{student?.guardian_name || '—'}</span>
              )}
            </div>
            <div className="data-row">
              <span className="label">Guardian Phone</span>
              {editMode ? (
                <input name="guardian_phone" value={formData.guardian_phone} onChange={handleInputChange} className="profile-input-sm" />
              ) : (
                <span className="value">{student?.guardian_phone || '—'}</span>
              )}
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
        {editMode ? (
          <button className="btn-action-primary" onClick={handleSave}>Save Changes</button>
        ) : (
          <button className="btn-action-primary" onClick={() => setEditMode(true)}>Edit Profile</button>
        )}
        <button className="btn-action-outline" onClick={() => navigate(PATHS.STUDENT.GRADES)}>View Grades</button>
      </div>

      <footer className="portal-footer">
        <p>© {new Date().getFullYear()} {student?.school_name || 'Genesis Engine'}. Institutional Excellence.</p>
      </footer>
    </div>
  );
}

