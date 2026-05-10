import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherGetProfile, teacherUpdateProfile, teacherGetAssignments } from '../../api/teacher/teacher'
import { PATHS } from '../../routes/paths'
import PremiumModal from '../../components/Common/PremiumModal'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import './TeacherProfile.css'

export default function TeacherProfile() {
  const { notify } = usePremiumNotification()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('personal')
  const [editMode, setEditMode] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [formData, setFormData] = useState({})
  const [photoPreview, setPhotoPreview] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [assignments, setAssignments] = useState({ subject_assignments: [], form_tutor_assignments: [] })
  const navigate = useNavigate()
  const activeCriteria = profile?.grading_criteria
  const criteriaLabels = activeCriteria?.labels || {}

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const [profileData, assignmentsData] = await Promise.all([
          teacherGetProfile(),
          teacherGetAssignments()
        ])
        setProfile(profileData)
        setAssignments(assignmentsData)
        setFormData({ ...profileData, current_password: '' })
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

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setSelectedFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPhotoPreview(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e) => {
    if (e) e.preventDefault()
    setLoading(true)
    try {
      const submissionData = { ...formData }
      if (selectedFile) {
        submissionData.profile_picture = selectedFile
      }

      await teacherUpdateProfile(submissionData)
      const { current_password, ...persistedFormData } = formData
      
      // Update local profile state
      setProfile({ 
        ...profile, 
        ...persistedFormData,
        photo_url: photoPreview || profile.photo_url 
      })
      
      setFormData(prev => ({ ...prev, current_password: '' }))
      setSelectedFile(null)
      setIsModalOpen(false)
      notify('Profile updated successfully!', 'success')
    } catch (err) {
      notify(err.message || 'Failed to update profile.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const tabs = [
    { id: 'personal', label: 'Personal Info', icon: '👤' },
    { id: 'work', label: 'Work Details', icon: '💼' }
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
            {photoPreview || profile.photo_url ? (
              <img src={photoPreview || profile.photo_url} alt={`${profile.first_name} ${profile.last_name}`} />
            ) : (
              <span className="avatar-initials">
                {profile.first_name?.[0]}{profile.last_name?.[0]}
              </span>
            )}
            <button className="avatar-edit-overlay" onClick={() => setIsModalOpen(true)}>
              <span>📷</span>
            </button>
          </div>
        </div>
        <div className="hero-info">
          <h1 className="profile-name">
            {profile.first_name} {profile.last_name}
          </h1>
          <p className="profile-role">Teacher - {profile.department}</p>
          <div className="hero-stats">
            <span className="stat" data-label="ID">{profile.employee_id}</span>
            <span className="stat" data-label="Email">{profile.email}</span>
            {profile.hire_date && (
              <span className="stat" data-label="Since">
                {new Date(profile.hire_date).getFullYear()}
              </span>
            )}
          </div>
        </div>
        <div className="hero-actions">
          <button className="btn-premium-cyan" onClick={() => setIsModalOpen(true)}>
            Edit Details
          </button>
          <button className="btn-secondary" onClick={() => navigate(PATHS.TEACHER.AUDIT_LOG)}>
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
            <div className="info-grid">
               <div className="info-card">
                  <h3>Identity Information</h3>
                  <div className="info-item">
                    <span className="label">Full Name</span>
                    <span>{profile.first_name} {profile.other_names} {profile.last_name}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">Username</span>
                    <span>{profile.username}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">Official Email</span>
                    <span>{profile.email}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">Primary Phone</span>
                    <span>{profile.phone_number || 'Not Provided'}</span>
                  </div>
               </div>
            </div>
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

              <div className="info-card">
                <h3>Active Grading System</h3>
                <div className="info-item">
                  <span className="label">Scheme</span>
                  <span>{activeCriteria?.name || 'Standard Scheme'}</span>
                </div>
                {profile.active_term && (
                  <div className="info-item">
                    <span className="label">Term</span>
                    <span>{profile.active_term.term} {profile.active_term.year ? `(${profile.active_term.year})` : ''}</span>
                  </div>
                )}
                <div className="info-item">
                  <span className="label">{criteriaLabels.test_1 || 'Test 1'}</span>
                  <span>{activeCriteria?.test_1_max ?? 15}</span>
                </div>
                <div className="info-item">
                  <span className="label">{criteriaLabels.group_work || 'Group Work'}</span>
                  <span>{activeCriteria?.group_work_max ?? 15}</span>
                </div>
                <div className="info-item">
                  <span className="label">{criteriaLabels.test_2 || 'Test 2'}</span>
                  <span>{activeCriteria?.test_2_max ?? 15}</span>
                </div>
                <div className="info-item">
                  <span className="label">{criteriaLabels.project_work || 'Project Work'}</span>
                  <span>{activeCriteria?.project_work_max ?? 15}</span>
                </div>
                <div className="info-item">
                  <span className="label">{criteriaLabels.exam_score || 'Exam'}</span>
                  <span>{activeCriteria?.exam_max ?? 100}</span>
                </div>
                <div className="info-item">
                  <span className="label">Weighting</span>
                  <span>{activeCriteria?.ca_weightage ?? 50}% CA / {activeCriteria?.exam_weightage ?? 50}% Exam</span>
                </div>
              </div>
            </div>
          </section>
        )}

      </div>
      {/* Edit Profile Modal */}
      <PremiumModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Edit Profile Details"
        size="large"
      >
        <form onSubmit={handleSubmit} className="modal-profile-form">
          <div className="profile-upload-section">
            <div className="preview-container-modal">
              {photoPreview || profile.photo_url ? (
                <img src={photoPreview || profile.photo_url} className="modal-avatar-preview" />
              ) : (
                <div className="modal-avatar-initials">
                  {profile.first_name?.[0]}{profile.last_name?.[0]}
                </div>
              )}
            </div>
            <div className="upload-controls">
              <label htmlFor="profile-upload" className="btn-secondary btn-sm">
                Choose New Photo
              </label>
              <input 
                id="profile-upload"
                type="file" 
                accept="image/*" 
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              <p className="upload-hint">JPG, PNG or GIF. Max 2MB.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label>Official Email</label>
              <input
                name="email"
                type="email"
                value={formData.email || ''}
                onChange={handleInputChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Institutional Handle</label>
              <input
                name="username"
                value={formData.username || ''}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>First Name</label>
              <input
                name="first_name"
                value={formData.first_name || ''}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>Last Name</label>
              <input
                name="last_name"
                value={formData.last_name || ''}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>Other Names</label>
              <input
                name="other_names"
                value={formData.other_names || ''}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>Phone Number</label>
              <input
                name="phone_number"
                value={formData.phone_number || ''}
                onChange={handleInputChange}
              />
            </div>
          </div>

          <div className="security-section-edit modal-section">
            <h3>Security & Credentials</h3>
            <p className="helper-text">Current password is required to verify identity for account changes.</p>
            
            <div className="form-grid">
              <div className="form-group">
                <label>Current Password</label>
                <input
                  name="current_password"
                  type="password"
                  value={formData.current_password || ''}
                  onChange={handleInputChange}
                  placeholder="Verify your identity"
                  required={formData.email !== profile.email || formData.username !== profile.username}
                />
              </div>
              <div className="form-group">
                <label>New Password (Optional)</label>
                <input 
                  type="password" 
                  placeholder="Enter new password" 
                  disabled 
                />
              </div>
            </div>
          </div>

          <div className="modal-actions-footer">
            <button type="submit" className="btn-premium-cyan" disabled={loading}>
              {loading ? 'Saving Changes...' : 'Save Changes'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel Modifying
            </button>
          </div>
        </form>
      </PremiumModal>
    </main>
  )
}

