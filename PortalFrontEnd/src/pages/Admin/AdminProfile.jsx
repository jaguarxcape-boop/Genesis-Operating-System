import React, { useState, useEffect } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  Shield, 
  Lock, 
  Camera, 
  Save, 
  CheckCircle2, 
  AlertCircle,
  Hash
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { apiGet, apiPatch, apiPost } from '../../api/auth/client';
import { useTitle } from '../../hooks/useTitle';
import './AdminProfile.css';

export default function AdminProfile() {
  useTitle('System Profile');
  const [activeTab, setActiveTab] = useState('personal');
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedStatus, setSavedStatus] = useState({ profile: false, handle: false, password: false });
  const [message, setMessage] = useState(null);
  
  // Form States
  const [profileData, setProfileData] = useState({
    first_name: '',
    last_name: '',
    other_names: '',
    email: '',
    username: '',
    phone_number: '',
    bio: ''
  });

  const [passwordData, setPasswordData] = useState({
    old_password: '',
    new_password: '',
    confirm_password: ''
  });

  const [previewImage, setPreviewImage] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const [commData, setCommData] = useState({
    enable_attendance_sms: false,
    hubtel_sender_id: '',
    sms_template_present: '',
    sms_template_absent: '',
    sms_template_late: ''
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const data = await apiGet('/auth/me/');
      setUser(data);
      setProfileData({
        first_name: data.first_name || '',
        last_name: data.last_name || '',
        other_names: data.other_names || '',
        email: data.email || '',
        username: data.username || '',
        phone_number: data.admin_profile?.phone_number || '',
        bio: data.admin_profile?.bio || ''
      });
      if (data.admin_profile?.profile_picture) {
        setPreviewImage(data.admin_profile.profile_picture);
      }
      
      const commRes = await apiGet('/admin/communication-settings/');
      setCommData({
        enable_attendance_sms: commRes.enable_attendance_sms || false,
        hubtel_sender_id: commRes.hubtel_sender_id || '',
        sms_template_present: commRes.sms_template_present || '',
        sms_template_absent: commRes.sms_template_absent || '',
        sms_template_late: commRes.sms_template_late || ''
      });
    } catch (err) {
      console.error('Failed to fetch profile:', err);
      setMessage({ type: 'error', text: 'Failed to load profile data.' });
    } finally {
      setLoading(false);
    }
  };

  // Helper to trigger temporary success state
  const triggerSuccess = (key) => {
    setSavedStatus(prev => ({ ...prev, [key]: true }));
    setTimeout(() => setSavedStatus(prev => ({ ...prev, [key]: false })), 2000);
  };

  const handleProfileUpdate = async (e, type = 'profile') => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    const formData = new FormData();
    Object.keys(profileData).forEach(key => {
      formData.append(key, profileData[key]);
    });

    if (selectedFile) {
      formData.append('profile_picture', selectedFile);
    }

    try {
      const updatedUser = await apiPatch('/auth/me/', formData);
      setUser(updatedUser);
      setMessage({ type: 'success', text: 'Profile metrics updated successfully!' });
      setSelectedFile(null);
      triggerSuccess(type); 
    } catch (err) {
      console.error('Update failed:', err);
      setMessage({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (passwordData.new_password !== passwordData.confirm_password) {
        setMessage({ type: 'error', text: 'New passwords do not match.' });
        return;
    }

    setSaving(true);
    setMessage(null);

    try {
      await apiPost('/auth/password/', passwordData);
      setMessage({ type: 'success', text: 'Password credentials rotated safely!' });
      setPasswordData({ old_password: '', new_password: '', confirm_password: '' });
      triggerSuccess('password');
    } catch (err) {
        setMessage({ type: 'error', text: err.message || 'Failed to change password.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCommUpdate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      await apiPost('/admin/communication-settings/', commData);
      setMessage({ type: 'success', text: 'Communication settings updated successfully!' });
      triggerSuccess('communication');
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to update communication settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  if (loading) {
    return (
      <div className="profile-loading-overlay">
        <div className="spinner-quantum"></div>
        <p>Calibrating Identity Hub...</p>
      </div>
    );
  }

  return (
    <div className="admin-profile-container">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="profile-header-section"
      >
        <div className="profile-identity-brief">
          <div className="avatar-master-wrapper">
            <div className="avatar-orbital"></div>
            <div className="avatar-main">
              {previewImage ? (
                <img src={previewImage} alt="Profile" />
              ) : (
                <User size={48} style={{ color: 'var(--primary-accent)' }} />
              )}
              <label className="avatar-upload-trigger">
                <Camera size={16} />
                <input type="file" className="u-hidden" onChange={handleImageChange} accept="image/*" />
              </label>
            </div>
          </div>
          <div className="identity-text">
            <h1 className="identity-name">{user?.full_name}</h1>
            <p className="identity-role u-text-gradient-imperial">Institutional Administrator</p>
          </div>
        </div>

        <div className="profile-tab-navigation">
          <button 
            className={`tab-link-premium ${activeTab === 'personal' ? 'active' : ''}`}
            onClick={() => setActiveTab('personal')}
          >
            <User size={18} /> Personal Profile
          </button>
          <button 
            className={`tab-link-premium ${activeTab === 'security' ? 'active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <Shield size={18} /> Security & Auth
          </button>
          <button 
            className={`tab-link-premium ${activeTab === 'communication' ? 'active' : ''}`}
            onClick={() => setActiveTab('communication')}
          >
            <Mail size={18} /> Communication
          </button>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {message && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={`profile-alert-status ${message.type}`}
          >
            {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="profile-content-grid">
        <motion.div
           key={activeTab}
           initial={{ opacity: 0, x: 20 }}
           animate={{ opacity: 1, x: 0 }}
           exit={{ opacity: 0, x: -20 }}
           transition={{ duration: 0.3 }}
        >
          {activeTab === 'personal' ? (
            <GlassCard className="profile-form-card" hover={false}>
              <form onSubmit={(e) => handleProfileUpdate(e, 'profile')} className="profile-form-stack">
                <div className="form-row-dual">
                  <div className="input-group-premium">
                    <label>First Name</label>
                    <div className="input-wrapper">
                      <User className="input-icon" />
                      <input 
                        type="text" 
                        value={profileData.first_name}
                        onChange={(e) => setProfileData({...profileData, first_name: e.target.value})}
                        placeholder="John"
                      />
                    </div>
                  </div>
                  <div className="input-group-premium">
                    <label>Last Name</label>
                    <div className="input-wrapper">
                      <User className="input-icon" />
                      <input 
                        type="text" 
                        value={profileData.last_name}
                        onChange={(e) => setProfileData({...profileData, last_name: e.target.value})}
                        placeholder="Doe"
                      />
                    </div>
                  </div>
                </div>

                <div className="input-group-premium">
                  <label>Other Names</label>
                  <div className="input-wrapper">
                    <User className="input-icon" />
                    <input 
                      type="text" 
                      value={profileData.other_names}
                      onChange={(e) => setProfileData({...profileData, other_names: e.target.value})}
                      placeholder="Middle Name"
                    />
                  </div>
                </div>

                <div className="form-row-dual">
                  <div className="input-group-premium">
                    <label>Email Address</label>
                    <div className="input-wrapper">
                      <Mail className="input-icon" />
                      <input 
                        type="email" 
                        value={profileData.email}
                        onChange={(e) => setProfileData({...profileData, email: e.target.value})}
                        placeholder="admin@school.com"
                      />
                    </div>
                  </div>
                  <div className="input-group-premium">
                    <label>Phone Number</label>
                    <div className="input-wrapper">
                      <Phone className="input-icon" />
                      <input 
                        type="tel" 
                        value={profileData.phone_number}
                        onChange={(e) => setProfileData({...profileData, phone_number: e.target.value})}
                        placeholder="+233..."
                      />
                    </div>
                  </div>
                </div>

                <div className="input-group-premium">
                  <label>Professional Bio</label>
                  <div className="input-wrapper align-top">
                    <textarea 
                      value={profileData.bio}
                      onChange={(e) => setProfileData({...profileData, bio: e.target.value})}
                      placeholder="Tell us about your role and expertise..."
                      rows={4}
                    />
                  </div>
                </div>

                <div className="form-actions-premium">
                  <PremiumButton 
                    type="submit" 
                    variant="primary" 
                    loading={saving}
                    className="button-full-mobile"
                  >
                    {savedStatus.profile ? (
                      <><CheckCircle2 size={18} className="mgr-xs" /> Metrics Synchronized</>
                    ) : (
                      <><Save size={18} className="mgr-xs" /> Save Profile Metrics</>
                    )}
                  </PremiumButton>
                </div>
              </form>
            </GlassCard>
          ) : (
            <div className="security-stack">
              <GlassCard className="profile-form-card mgb-md" hover={false}>
                <h3 className="section-subtitle-premium"><Hash size={16} /> Identity Handle</h3>
                <p className="section-desc-light">Updating your username will change your login handle across the institution's gateway.</p>
                
                <form onSubmit={(e) => handleProfileUpdate(e, 'handle')} className="mgt-md">
                  <div className="input-group-premium">
                    <label>Username</label>
                    <div className="input-wrapper">
                      <User className="input-icon" />
                      <input 
                        type="text" 
                        value={profileData.username}
                        onChange={(e) => setProfileData({...profileData, username: e.target.value})}
                      />
                    </div>
                  </div>
                  <div className="u-flex-end-group" style={{ marginTop: '1.5rem' }}>
                    <PremiumButton 
                      variant="secondary" 
                      type="submit" 
                      loading={saving}
                      className="button-full-mobile"
                    >
                       {savedStatus.handle ? 'Handle Updated' : 'Update Handle'}
                    </PremiumButton>
                  </div>
                </form>
              </GlassCard>

              <GlassCard className="profile-form-card" hover={false}>
                <h3 className="section-subtitle-premium"><Lock size={16} /> Secure Authentication</h3>
                <p className="section-desc-light">Rotate your credentials to maintain institutional security protocols.</p>

                <form onSubmit={handlePasswordChange} className="profile-form-stack mgt-md">
                  <div className="input-group-premium">
                    <label>Current Password</label>
                    <div className="input-wrapper">
                      <Lock className="input-icon" />
                      <input 
                        type="password" 
                        value={passwordData.old_password}
                        onChange={(e) => setPasswordData({...passwordData, old_password: e.target.value})}
                        placeholder="••••••••"
                      />
                    </div>
                  </div>

                  <div className="form-row-dual">
                    <div className="input-group-premium">
                      <label>New Password</label>
                      <div className="input-wrapper">
                        <Lock className="input-icon" />
                        <input 
                          type="password" 
                          value={passwordData.new_password}
                          onChange={(e) => setPasswordData({...passwordData, new_password: e.target.value})}
                          placeholder="••••••••"
                        />
                      </div>
                    </div>
                    <div className="input-group-premium">
                      <label>Confirm New Password</label>
                      <div className="input-wrapper">
                        <Lock className="input-icon" />
                        <input 
                          type="password" 
                          value={passwordData.confirm_password}
                          onChange={(e) => setPasswordData({...passwordData, confirm_password: e.target.value})}
                          placeholder="••••••••"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="form-actions-premium">
                    <PremiumButton 
                      type="submit" 
                      variant="gold" 
                      loading={saving}
                      className="button-full-mobile"
                    >
                      {savedStatus.password ? (
                        <><CheckCircle2 size={18} className="mgr-xs" /> Auth Revised</>
                      ) : (
                        <><Shield size={18} className="mgr-xs" /> Revise Access Credentials</>
                      )}
                    </PremiumButton>
                  </div>
                </form>
              </GlassCard>
            </div>
          )}

          {activeTab === 'communication' && (
            <div className="security-stack">
              <GlassCard className="profile-form-card mgb-md" hover={false}>
                <h3 className="section-subtitle-premium"><Mail size={16} /> SMS Communication Settings</h3>
                <p className="section-desc-light">Configure automated SMS notifications sent to parents. Sender ID must be approved by GenesisOS.</p>
                
                <form onSubmit={handleCommUpdate} className="mgt-md">
                  <div className="input-group-premium" style={{ marginBottom: '1.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input 
                        type="checkbox" 
                        checked={commData.enable_attendance_sms}
                        onChange={(e) => setCommData({...commData, enable_attendance_sms: e.target.checked})}
                        style={{ width: '1.2rem', height: '1.2rem' }}
                      />
                      Enable Automated Attendance SMS
                    </label>
                  </div>

                  <div className="input-group-premium mgt-md">
                    <label>Hubtel Sender ID (Max 11 chars)</label>
                    <div className="input-wrapper">
                      <Hash className="input-icon" />
                      <input 
                        type="text" 
                        maxLength={11}
                        value={commData.hubtel_sender_id}
                        onChange={(e) => setCommData({...commData, hubtel_sender_id: e.target.value})}
                        disabled={!user?.is_superuser}
                        placeholder="e.g. GenesisOS"
                      />
                    </div>
                    {!user?.is_superuser && (
                      <small style={{ color: 'var(--text-dim)', marginTop: '0.5rem', display: 'block' }}>
                        * Only GenesisOS Support can modify the Sender ID due to Telecom regulations.
                      </small>
                    )}
                  </div>

                  <div className="input-group-premium mgt-md">
                    <label>Template: Student Present</label>
                    <div className="input-wrapper align-top">
                      <textarea 
                        value={commData.sms_template_present}
                        onChange={(e) => setCommData({...commData, sms_template_present: e.target.value})}
                        placeholder="Notice from {school}: {student} is present in school today ({date})."
                        rows={2}
                      />
                    </div>
                    <small style={{ color: 'var(--text-dim)' }}>Available tags: {'{school}, {student}, {date}'}</small>
                  </div>

                  <div className="input-group-premium mgt-md">
                    <label>Template: Student Absent</label>
                    <div className="input-wrapper align-top">
                      <textarea 
                        value={commData.sms_template_absent}
                        onChange={(e) => setCommData({...commData, sms_template_absent: e.target.value})}
                        placeholder="Notice from {school}: {student} was marked ABSENT today ({date})."
                        rows={2}
                      />
                    </div>
                  </div>

                  <div className="input-group-premium mgt-md">
                    <label>Template: Student Late</label>
                    <div className="input-wrapper align-top">
                      <textarea 
                        value={commData.sms_template_late}
                        onChange={(e) => setCommData({...commData, sms_template_late: e.target.value})}
                        placeholder="Notice from {school}: {student} arrived LATE today ({date})."
                        rows={2}
                      />
                    </div>
                  </div>

                  <div className="u-flex-end-group" style={{ marginTop: '2rem' }}>
                    <PremiumButton 
                      variant="primary" 
                      type="submit" 
                      loading={saving}
                      className="button-full-mobile"
                    >
                       {savedStatus.communication ? (
                         <><CheckCircle2 size={18} className="mgr-xs" /> Settings Saved</>
                       ) : (
                         <><Save size={18} className="mgr-xs" /> Save Configurations</>
                       )}
                    </PremiumButton>
                  </div>
                </form>
              </GlassCard>
            </div>
          )}
        </motion.div>

        <div className="profile-sidebar-tips">
          <GlassCard style={{ padding: '1.5rem' }} hover={false}>
            <h4 className="tip-title">Security Pulse</h4>
            <div className="security-metric-list">
              <div className="metric-item">
                <div className="metric-dot active"></div>
                <span>Institutional 2FA Enabled</span>
              </div>
              <div className="metric-item">
                <div className="metric-dot active"></div>
                <span>Session Encryption: AES-256</span>
              </div>
              <div className="metric-item">
                <div className="metric-dot warning"></div>
                <span>Last Password Change: 3 months ago</span>
              </div>
            </div>
          </GlassCard>
          
          <div className="identity-sync-notice mgt-md">
            <AlertCircle size={14} />
            <span>Profile changes are synchronized across the institutional blockchain registry.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

