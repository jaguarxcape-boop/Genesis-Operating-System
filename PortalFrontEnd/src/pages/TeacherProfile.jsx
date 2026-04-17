import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { teacherGetProfile } from '../api/teacher'
import './TeacherProfile.css'

export default function TeacherProfile() {
  const { user } = useAuth()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('personal')
  const [editMode, setEditMode] = useState(false)
  const [formData, setFormData] = useState({})
  const navigate = useNavigate()

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await teacherGetProfile()
        setProfile(data)
        setFormData(data)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchProfile()
  }, [])

  const handleInputChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    // TODO: Add update API call
    setEditMode(false)
    alert('Profile updated! (API integration needed)')
  }

  const tabs = [
    { id: 'personal', label: 'Personal Info', icon: '👤' },
    { id: 'work', label: 'Work Details', icon: '💼' },
    { id: 'assignments', label: 'Current Assignments', icon: '📚' }
  ]

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner"></div>
        <p>Loading profile...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="error-screen">
        <h2>Error loading profile</h2>
        <p>{error}</p>
        <button className="btn-primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    )
  }

  return (
    <main className="teacher-profile">
      {/* Hero Section */}
      <header className="profile-hero">
        <div className="hero-avatar">
          <div className="avatar-placeholder">
            {profile.photo_url ? (
              <img src={profile.photo_url} alt={`${profile.first_name} ${profile.last_name}`} />
            ) : (
              <span className="avatar-initials">
                {profile.first_name?.[0]}{profile.last_name?.[0]}
              </span>
            )}
          </div>
        </div>
        <div className="hero-info">
          <h1 className="profile-name">
            {profile.first_name} {profile.last_name}
          </h1>
          <p className="profile-role">Teacher - {profile.department}</p>
          <div className="hero-stats">
            <span className="stat">ID: {profile.employee_id}</span>
            <span className="stat">Email: {profile.email}</span>
            {profile.hire_date && <span className="stat">Since: {new Date(profile.hire_date).getFullYear()}</span>}
          </div>
        </div>
        <div className="hero-actions">
          <button 
            className={`btn-edit ${editMode ? 'btn-success' : 'btn-primary'}`}
            onClick={() => setEditMode(!editMode)}
          >
            {editMode ? 'Save Changes' : 'Edit Profile'}
          </button>
          <button className="btn-secondary" onClick={() => navigate('/teacher/audit-log')}>
            Audit Log
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="profile-tabs">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="tab-icon">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="profile-content">
        {activeTab === 'personal' && (
          <section className="tab-panel">
            <form onSubmit={handleSubmit} className="profile-form">
              <div className="form-grid">
                <div className="form-group">
                  <label>Email</label>
                  <input
                    name="email"
                    type="email"
                    value={formData.email || ''}
                    onChange={handleInputChange}
                    disabled={!editMode}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>First Name</label>
                  <input
                    name="first_name"
                    value={formData.first_name || ''}
                    onChange={handleInputChange}
                    disabled={!editMode}
                  />
                </div>
                <div className="form-group">
                  <label>Last Name</label>
                  <input
                    name="last_name"
                    value={formData.last_name || ''}
                    onChange={handleInputChange}
                    disabled={!editMode}
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    name="phone"
                    value={formData.phone || ''}
                    onChange={handleInputChange}
                    disabled={!editMode}
                  />
                </div>
                {editMode && (
                  <>
                    <div className="form-group full">
                      <label>Change Password</label>
                      <input type="password" placeholder="Enter new password" disabled />
                    </div>
                  </>
                )}
              </div>
            </form>
          </section>
        )}

        {activeTab === 'work' && (
          <section className="tab-panel">
            <div className="info-grid">
              <div className="info-card">
                <h3>Employment Details</h3>
                <div className="info-item">
                  <span className="label">Employee ID</span>
                  <span>{profile.employee_id}</span>
                </div>
                <div className="info-item">
                  <span className="label">Department</span>
                  <span>{profile.department}</span>
                </div>
                {profile.hire_date && (
                  <div className="info-item">
                    <span className="label">Hired</span>
                    <span>{new Date(profile.hire_date).toLocaleDateString()}</span>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'assignments' && (
          <section className="tab-panel">
            <h3>Current Term Assignments</h3>
            <p className="muted">Class teacher and subject teaching roles for active term.</p>
            {/* Placeholder - integrate from dashboard data */}
            <div className="empty-state">
              <p>Assignments load from dashboard data</p>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}

