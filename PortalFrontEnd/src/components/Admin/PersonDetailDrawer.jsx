import { useState, useEffect } from 'react';
import { X, User, Mail, Phone, MapPin, GraduationCap, Briefcase, ShieldCheck, ShieldAlert, History, Save, RotateCcw, Calendar, Clock, Fingerprint, BookOpen, UserCheck, AlertCircle, KeyRound, ShieldBan, Eye, EyeOff, Trash2, Loader2, RefreshCw } from 'lucide-react';
import GlassCard from '../Common/GlassCard';
import PremiumButton from '../Common/PremiumButton';
import { updateStudentProfile, updateTeacherProfile, assignSubjectToTeacher, assignFormToTeacher, updateUserAuth, fetchTeacherLoad, deassignSubject, deassignForm } from '../../api/admin/people';
import { getSubjects, getForms, getTerms } from '../../api/admin/academics';

export default function PersonDetailDrawer({ person, onClose, role, onUpdateSuccess }) {
  const [view, setView] = useState('info'); // 'info' or 'audit'
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({});
  const [loading, setLoading] = useState(false);

  // Academics Lookups for Shortcuts
  const [academics, setAcademics] = useState({ subjects: [], forms: [], term: null });
  const [assignmentState, setAssignmentState] = useState({ 
    type: null, // 'subject' or 'form'
    targetId: '', 
    subTargetId: '', // For subject mapping (formId)
    submitting: false,
    feedback: null 
  });
  const [teacherLoad, setTeacherLoad] = useState({ subjects: [], forms: [] });
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState(null);

  // Auth Credentials State
  const [authFormData, setAuthFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [authFeedback, setAuthFeedback] = useState(null);

  useEffect(() => {
    if (person) {
      setFormData({ ...person });
      setAuthFormData({
        username: person.user_username || '',
        email: person.user_email || person.email || '',
        password: '',
        confirmPassword: ''
      });
      setIsEditing(false);
      setView('info');
      setAssignmentState({ type: null, targetId: '', subTargetId: '', submitting: false, feedback: null });
      setAuthFeedback(null);
      
      if (role === 'STAFF') {
        fetchAcademics();
        loadTeacherData(person.id);
      }
    }
  }, [person]);

  const loadTeacherData = async (tid) => {
    try {
      const load = await fetchTeacherLoad(tid);
      console.log(`[Diagnostic] Teacher Load Hydration for ID ${tid}:`, load);
      setTeacherLoad(load);
    } catch (e) {
      console.error('Failed to load teacher load', e);
    }
  };

  const handleRemoveAssignment = async (type, id) => {
    if (!window.confirm('Are you sure you want to remove this academic assignment? This cannot be undone.')) return;
    
    try {
      setAssignmentState(prev => ({ ...prev, submitting: true }));
      if (type === 'subject') {
        await deassignSubject(id);
      } else {
        await deassignForm(id);
      }
      // Refresh load
      loadTeacherData(person.id);
    } catch (e) {
      console.error('Failed to remove assignment', e);
      alert('Operation failed: ' + e.message);
    } finally {
      setAssignmentState(prev => ({ ...prev, submitting: false }));
    }
  };

  const fetchAcademics = async () => {
    try {
      const [s, f, t] = await Promise.all([getSubjects(), getForms(), getTerms()]);
      setAcademics({
        subjects: s?.results || [],
        forms: f?.results || [],
        term: t?.results?.find(x => x.is_active) || null
      });
    } catch (err) {
      console.error('Academics lookup failed', err);
    }
  };

  if (!person) return null;

  const handleSave = async () => {
    setLoading(true);
    try {
      if (role === 'STUDENT') {
        await updateStudentProfile(person.uuid, formData);
      } else {
        await updateTeacherProfile(person.uuid, formData);
      }
      setIsEditing(false);
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (err) {
      console.error('Failed to update profile', err);
      alert('Failed to save changes. Please check your network or try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    const newStatus = !formData.is_active;
    setFormData({ ...formData, is_active: newStatus });
    // Proactively save status toggle
    try {
      if (role === 'STUDENT') {
        await updateStudentProfile(person.uuid, { is_active: newStatus });
      } else {
        const staffStatus = newStatus ? 'ACTIVE' : 'RESIGNED';
        await updateTeacherProfile(person.uuid, { is_active: newStatus, status: staffStatus });
        setFormData(prev => ({ ...prev, status: staffStatus }));
      }
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (e) {
      setFormData({ ...formData, is_active: !newStatus }); // Revert on failure
    }
  };

  const handleStatusChange = async (newStatus) => {
    setStatusUpdating(true);
    setStatusError(null);
    setFormData({ ...formData, status: newStatus });
    try {
      await updateTeacherProfile(person.uuid, { status: newStatus });
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (e) {
      setFormData({ ...formData, status: person.status }); // Revert
      setStatusError(newStatus); // Store the failed status for retry
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleCommitAssignment = async () => {
    if (!academics.term) {
      setAssignmentState(prev => ({ ...prev, feedback: { type: 'error', message: 'No active term found.' } }));
      return;
    }
    setAssignmentState(prev => ({ ...prev, submitting: true, feedback: null }));
    try {
      if (assignmentState.type === 'subject') {
        await assignSubjectToTeacher({
          teacher: person.id,
          subject: assignmentState.targetId,
          form: assignmentState.subTargetId,
          term: academics.term.id
        });
      } else {
        await assignFormToTeacher({
          teacher: person.id,
          form: assignmentState.targetId,
          term: academics.term.id
        });
      }
      setAssignmentState(prev => ({ ...prev, type: null, feedback: { type: 'success', message: 'Assignment saved.' } }));
      setTimeout(() => setAssignmentState(prev => ({ ...prev, feedback: null })), 3000);
    } catch (err) {
      setAssignmentState(prev => ({ ...prev, feedback: { type: 'error', message: 'Assignment failed.' } }));
    } finally {
      setAssignmentState(prev => ({ ...prev, submitting: false }));
    }
  };

  const handleUpdateAuth = async () => {
    if (!authFormData.password) {
      setAuthFeedback({ type: 'error', message: 'Please enter a new password.' });
      return;
    }
    if (authFormData.password !== authFormData.confirmPassword) {
      setAuthFeedback({ type: 'error', message: 'Passwords do not match.' });
      return;
    }
    setLoading(true);
    setAuthFeedback(null);
    try {
      const payload = {
        password: authFormData.password
      };

      // Extract User UUID - for the lookup field 'uuid'
      const userId = person.user_uuid || person.user_id;
      await updateUserAuth(userId, payload);
      setAuthFeedback({ type: 'success', message: 'Password updated successfully!' });
      setAuthFormData(prev => ({ ...prev, password: '', confirmPassword: '' }));
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (err) {
      setAuthFeedback({ type: 'error', message: 'Failed to update password.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="drawer-content-wrapper" onClick={e => e.stopPropagation()}>
        <GlassCard className="drawer-card" hover={false}>
          {/* Drawer Header */}
          <div className="drawer-header">
            <div className="drawer-title-group">
              <div className="drawer-avatar-large">
                {person.user_first_name?.[0] || person.first_name?.[0] || 'U'}
              </div>
              <div>
                <h2 className="drawer-name">
                  {person.user_first_name || person.first_name} {person.user_last_name || person.last_name}
                </h2>
                <p className="drawer-id">
                  {role === 'STUDENT' ? `Admission ID: ${person.admission_number || 'N/A'}` : `Employee ID: ${person.employee_id || 'N/A'}`}
                </p>
              </div>
            </div>
            <button className="drawer-close-btn" onClick={onClose}>
              <X className="u-w-6 u-h-6" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="drawer-body">
            {view === 'info' ? (
              <>
                {/* Status Section */}
                <div className="drawer-section">
                  <div className="drawer-status-bar">
                    {role === 'STUDENT' ? (
                      <div 
                        className={`status-pill ${formData.is_active ? 'active' : 'inactive'} u-cursor-pointer u-hover-saturate-150 u-transition-all`}
                        onClick={handleToggleStatus}
                        title="Click to toggle account status"
                      >
                        {formData.is_active ? <ShieldCheck className="u-w-3 u-h-3 u-mr-1" /> : <ShieldAlert className="u-w-3 u-h-3 u-mr-1" />}
                        {formData.is_active ? 'Active Institution Status' : 'Inactive / Access Denied'}
                      </div>
                    ) : (
                      <div className="u-flex u-items-center u-gap-2">
                        <select 
                          className={`status-select-premium ${formData.status?.toLowerCase()}`}
                          value={formData.status}
                          onChange={(e) => handleStatusChange(e.target.value)}
                          disabled={statusUpdating}
                        >
                          <option value="ACTIVE">Active Duty</option>
                          <option value="ON_LEAVE">Study Leave</option>
                          <option value="SABBATICAL">Sabbatical</option>
                          <option value="RESIGNED">Resigned / Terminated</option>
                        </select>

                        {statusUpdating && (
                          <div className="u-flex u-items-center u-gap-1-5 u-ml-2">
                             <Loader2 className="u-w-3 u-h-3 u-text-accent-gold u-animate-spin" />
                             <span className="u-text-10px u-text-accent-gold u-font-bold">Syncing...</span>
                          </div>
                        )}

                        {statusError && !statusUpdating && (
                          <div className="u-flex u-items-center u-gap-1-5 u-ml-2 u-group u-cursor-pointer" onClick={() => handleStatusChange(statusError)}>
                             <RefreshCw className="u-w-3 u-h-3 u-text-red-400 u-group-hover-rotate-180 u-transition-all" />
                             <span className="u-text-10px u-text-red-400 u-font-bold">Retry?</span>
                          </div>
                        )}

                        {!formData.is_active && !statusUpdating && !statusError && (
                           <ShieldAlert className="u-w-4 u-h-4 u-text-red-500" title="Account Locked" />
                        )}
                      </div>
                    )}
                    <div className="role-tag">{role}</div>
                  </div>
                </div>

                {/* Account Details */}
                <div className="drawer-section">
                  <div className="u-flex u-items-center u-justify-between u-mb-4">
                    <h3 className="section-label u-m-0">Account Details</h3>
                  </div>

                  {isEditing ? (
                    <div className="u-flex u-flex-col u-gap-4">
                      {/* Name Fields */}
                      <div className="u-grid u-grid-cols-2 u-gap-3">
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">First Name</label>
                          <input 
                            className="premium-input-sm" 
                            value={formData.user_first_name || ''} 
                            onChange={e => setFormData({...formData, user_first_name: e.target.value})}
                            placeholder="First Name"
                          />
                        </div>
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Last Name</label>
                          <input 
                            className="premium-input-sm" 
                            value={formData.user_last_name || ''} 
                            onChange={e => setFormData({...formData, user_last_name: e.target.value})}
                            placeholder="Last Name"
                          />
                        </div>
                      </div>
                      
                      <div className="u-flex u-flex-col u-gap-1">
                        <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Other Names (Optional)</label>
                        <input 
                          className="premium-input-sm" 
                          value={formData.user_other_names || ''} 
                          onChange={e => setFormData({...formData, user_other_names: e.target.value})}
                          placeholder="Other Names"
                        />
                      </div>

                      {/* Account Fields */}
                      <div className="u-grid u-grid-cols-2 u-gap-3">
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Username</label>
                          <input 
                            className="premium-input-sm" 
                            value={formData.user_username || ''} 
                            onChange={e => setFormData({...formData, user_username: e.target.value})}
                            placeholder="Username"
                          />
                        </div>
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Email Address</label>
                          <input 
                            className="premium-input-sm" 
                            value={formData.user_email || ''} 
                            onChange={e => setFormData({...formData, user_email: e.target.value})}
                            placeholder="Email Address"
                          />
                        </div>
                      </div>

                      <div className="u-grid u-grid-cols-2 u-gap-3">
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">User Role</label>
                          <select 
                            className="premium-input-sm" 
                            value={formData.user_role} 
                            onChange={e => setFormData({...formData, user_role: e.target.value})}
                          >
                            <option value="STUDENT">Student</option>
                            <option value="TEACHER">Staff / Teacher</option>
                            <option value="ADMIN">Administrator</option>
                          </select>
                        </div>
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Approval Status</label>
                          <select 
                            className="premium-input-sm" 
                            value={formData.user_is_approved} 
                            onChange={e => setFormData({...formData, user_is_approved: e.target.value === 'true'})}
                          >
                            <option value="true">Approved</option>
                            <option value="false">Pending Approval</option>
                          </select>
                        </div>
                      </div>

                      {/* Contact & Gender */}
                      <div className="u-grid u-grid-cols-2 u-gap-3 u-mt-2 u-pt-4 u-border-t u-border-white-5">
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Personal Contact</label>
                          <input 
                            className="premium-input-sm" 
                            value={role === 'STUDENT' ? (formData.guardian_phone || '') : (formData.phone_number || '')} 
                            onChange={e => setFormData(prev => ({
                              ...prev, 
                              [role === 'STUDENT' ? 'guardian_phone' : 'phone_number']: e.target.value
                            }))}
                            placeholder="Contact Phone"
                          />
                        </div>
                        <div className="u-flex u-flex-col u-gap-1">
                          <label className="u-text-10px u-uppercase u-font-bold u-opacity-60">Gender</label>
                          <select 
                            className="premium-input-sm" 
                            value={formData.gender} 
                            onChange={e => setFormData({...formData, gender: e.target.value})}
                          >
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="contact-grid">
                      <div className="contact-item">
                        <User className="u-w-4 u-h-4 u-text-accent-gold" />
                        <span>{person.user_first_name} {person.user_last_name} {person.user_other_names ? `(${person.user_other_names})` : ''}</span>
                      </div>
                      <div className="contact-item">
                        <Mail className="u-w-4 u-h-4 u-text-accent-gold" />
                        <span>{person.user_email || person.email}</span>
                      </div>
                      <div className="contact-item">
                        <Fingerprint className="u-w-4 u-h-4 u-text-accent-gold" />
                        <span>Handle: @{person.user_username}</span>
                      </div>
                      <div className="contact-item">
                        <Phone className="u-w-4 u-h-4 u-text-accent-gold" />
                        <span>{role === 'STUDENT' ? (formData.guardian_phone || 'No phone') : (formData.phone_number || 'No phone')}</span>
                      </div>
                      <div className="contact-item">
                         <ShieldCheck className="u-w-4 u-h-4 u-text-accent-gold" />
                         <span>{formData.user_is_approved ? 'Verified Access' : 'Awaiting Approval'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Academic / Professional Details */}
                <div className="drawer-section">
                  <h3 className="section-label">{role === 'STUDENT' ? 'Academic Placement' : 'Professional Record'}</h3>
                  <div className="info-modern-list">
                    <div className="info-row u-text-sm">
                      <span className="info-label">Department</span>
                      <span className="info-value">{person.department_name || person.department || 'Unassigned'}</span>
                    </div>
                    {role === 'STUDENT' ? (
                      <>
                        <div className="info-row u-text-sm">
                          <span className="info-label">Current Form</span>
                          <span className="info-value">{person.form_name || 'N/A'}</span>
                        </div>
                        <div className="info-row u-text-sm">
                          <span className="info-label">Alma Mater</span>
                          {isEditing ? (
                            <input 
                              className="premium-input-sm u-text-right" 
                              value={formData.previous_school || ''} 
                              onChange={e => setFormData({...formData, previous_school: e.target.value})}
                              placeholder="Previous School"
                            />
                          ) : (
                            <span className="info-value">{formData.previous_school || 'N/A'}</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="info-row u-text-sm">
                          <span className="info-label">Qualification</span>
                          {isEditing ? (
                            <select 
                              className="premium-input-sm u-text-right" 
                              value={formData.qualification} 
                              onChange={e => setFormData({...formData, qualification: e.target.value})}
                            >
                              <option value="DIPLOMA">Diploma</option>
                              <option value="DEGREE">Bachelor Degree</option>
                              <option value="MASTERS">Masters Degree</option>
                              <option value="PHD">PhD</option>
                              <option value="OTHER">Other</option>
                            </select>
                          ) : (
                            <span className="info-value">{formData.qualification || 'Not Specified'}</span>
                          )}
                        </div>
                        <div className="info-row u-text-sm">
                          <span className="info-label">Specialization</span>
                          {isEditing ? (
                            <select 
                              className="premium-input-sm u-text-right" 
                              value={formData.specialization} 
                              onChange={e => setFormData({...formData, specialization: e.target.value})}
                            >
                              <option value="GENERAL">General / Primary</option>
                              <option value="MATHEMATICS">Mathematics</option>
                              <option value="ENGLISH">English</option>
                              <option value="SCIENCE">Science</option>
                              <option value="SOCIAL_STUDIES">Social Studies</option>
                              <option value="COMPUTING">Computing</option>
                              <option value="FRENCH">French</option>
                              <option value="RME">RME</option>
                              <option value="OTHER">Other</option>
                            </select>
                          ) : (
                            <span className="info-value">{formData.specialization || 'General'}</span>
                          )}
                        </div>
                      </>
                      )}
                    </div>
                  </div>

                {/* TEACHER ONLY - Current Load Summary */}
                {role === 'STAFF' && (
                  <div className="drawer-section career-load-summary slide-in-bottom">
                    <h3 className="section-label u-flex u-justify-between u-items-center u-gap-4">
                      <span>Current Teaching Load</span>
                      <span className="u-text-10px u-font-mono u-opacity-50 u-uppercase u-tracking-widest">{academics.term?.term.replace('_', ' ')}</span>
                    </h3>
                    
                    <div className="load-grid">
                      {teacherLoad.subjects.length > 0 || teacherLoad.forms.length > 0 ? (
                        <>
                          {teacherLoad.subjects.map(s => (
                            <div key={`s-${s.id}`} className="load-item u-group">
                              <BookOpen className="u-w-3 u-h-3 u-text-accent-gold" />
                              <span>{s.subject_name}</span>
                              <span className="load-tag">{s.form_name}</span>
                              <button 
                                onClick={() => handleRemoveAssignment('subject', s.id)}
                                className="u-opacity-0 u-group-hover-opacity-100 u-p-1 u-hover-bg-red-500-20 u-hover-text-red-400 u-rounded u-transition-all u-ml-2"
                                title="Remove Assignment"
                              >
                                <Trash2 className="u-w-3 u-h-3" />
                              </button>
                            </div>
                          ))}
                          {teacherLoad.forms.map(f => (
                            <div key={`f-${f.id}`} className="load-item u-group">
                              <UserCheck className="u-w-3 u-h-3 u-text-emerald-500" />
                              <span>Form Tutor</span>
                              <span className="load-tag">{f.form_name}</span>
                              <button 
                                onClick={() => handleRemoveAssignment('form', f.id)}
                                className="u-opacity-0 u-group-hover-opacity-100 u-p-1 u-hover-bg-red-500-20 u-hover-text-red-400 u-rounded u-transition-all u-ml-2"
                                title="Remove Appointment"
                              >
                                <Trash2 className="u-w-3 u-h-3" />
                              </button>
                            </div>
                          ))}
                        </>
                      ) : (
                        <p className="u-text-11px u-text-text-muted u-italic u-py-2">No active assignments for this term.</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Guardian Info (Students Only) */}
                {role === 'STUDENT' && (
                  <div className="drawer-section alternate-bg">
                    <h3 className="section-label">Guardian Details</h3>
                    <div className="guardian-card-mini">
                      {isEditing ? (
                        <div className="u-flex u-flex-col u-gap-2">
                           <input 
                            className="premium-input-sm" 
                            value={formData.guardian_name || ''} 
                            onChange={e => setFormData({...formData, guardian_name: e.target.value})}
                            placeholder="Guardian Name"
                          />
                          <input 
                            className="premium-input-sm" 
                            value={formData.guardian_phone || ''} 
                            onChange={e => setFormData({...formData, guardian_phone: e.target.value})}
                            placeholder="Guardian Phone"
                          />
                           <textarea 
                            className="premium-input-sm u-min-h-60px" 
                            value={formData.residential_address || ''} 
                            onChange={e => setFormData({...formData, residential_address: e.target.value})}
                            placeholder="Residential / GPS Address"
                          />
                        </div>
                      ) : (
                        <>
                          <p className="guardian-name">{formData.guardian_name || 'Not Recorded'}</p>
                          <div className="guardian-contact">
                            <Phone className="u-w-3 u-h-3 u-text-accent-gold" />
                            <span>{formData.guardian_phone || 'No phone'}</span>
                          </div>
                          {formData.residential_address && (
                            <div className="guardian-contact u-mt-2">
                              <MapPin className="u-w-3 u-h-3 u-text-accent-gold" />
                              <span className="u-text-xs">{formData.residential_address}</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Administrative Fast-Tracks (Teachers Only) */}
                {role === 'STAFF' && !isEditing && (
                  <div className="drawer-section fast-track-panel">
                    <h3 className="section-label u-flex u-items-center u-gap-2">
                       Administrative Fast-Tracks
                    </h3>
                    
                    {formData.status !== 'ACTIVE' ? (
                       <div className="ft-lockout-notice">
                          <ShieldAlert className="u-w-5 u-h-5 u-text-accent-gold" />
                          <div>
                            <p className="u-font-bold u-text-accent-gold">Fast-Tracks Disabled</p>
                            <p className="u-text-10px u-opacity-80">Teacher is not on Active Duty status. Operational mapping is restricted.</p>
                          </div>
                       </div>
                    ) : (
                      <>
                        <div className="fast-track-actions">
                      <button 
                        className={`ft-action-btn ${assignmentState.type === 'subject' ? 'active' : ''}`}
                        onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'subject' ? null : 'subject', feedback: null }))}
                      >
                              <BookOpen className="u-w-4 u-h-4" /> Assign Subject
                      </button>
                      <button 
                         className={`ft-action-btn ${assignmentState.type === 'form' ? 'active' : ''}`}
                         onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'form' ? null : 'form', feedback: null }))}
                      >
                        <UserCheck className="u-w-4 u-h-4" /> Appoint Form Tutor
                      </button>
                    </div>

                    {assignmentState.type === 'subject' && (
                      <div className="ft-form-compact slide-in-bottom">
                         <select 
                            className="premium-input-sm"
                            value={assignmentState.targetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, targetId: e.target.value }))}
                         >
                            <option value="">Select Subject</option>
                            {academics.subjects
                              .filter(s => s.department === person.department)
                              .map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                         </select>
                         <select 
                            className="premium-input-sm"
                            value={assignmentState.subTargetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, subTargetId: e.target.value }))}
                         >
                            <option value="">Select Form / Class</option>
                            {academics.forms
                              .filter(f => f.department === person.department)
                              .map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                         </select>
                         <PremiumButton 
                            variant="primary" 
                            size="sm" 
                            fullWidth 
                            onClick={handleCommitAssignment}
                            loading={assignmentState.submitting}
                            disabled={!assignmentState.targetId || !assignmentState.subTargetId}
                         >
                           Save Assignment
                         </PremiumButton>
                      </div>
                    )}

                    {assignmentState.type === 'form' && (
                      <div className="ft-form-compact slide-in-bottom">
                         <p className="u-text-10px u-text-text-muted u-mb-2">Assign {person.user_first_name} as the primary Form Tutor for selected class.</p>
                         <select 
                            className="premium-input-sm"
                            value={assignmentState.targetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, targetId: e.target.value }))}
                         >
                            <option value="">Select Class</option>
                            {academics.forms
                              .filter(f => f.department === person.department)
                              .map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                         </select>
                         <PremiumButton 
                            variant="primary" 
                            size="sm" 
                            fullWidth 
                            onClick={handleCommitAssignment}
                            loading={assignmentState.submitting}
                            disabled={!assignmentState.targetId}
                         >
                           Assign Class Teacher
                         </PremiumButton>
                      </div>
                    )}

                    {assignmentState.feedback && (
                      <div className={`ft-feedback ${assignmentState.feedback.type}`}>
                        {assignmentState.feedback.type === 'success' ? <ShieldCheck className="u-w-3 u-h-3" /> : <AlertCircle className="u-w-3 u-h-3" />}
                        {assignmentState.feedback.message}
                      </div>
                    )}
                   </>
                )}
              </div>
            )}
          </>
        ) : view === 'audit' ? (
              <div className="audit-timeline">
                <div className="drawer-section">
                  <h3 className="section-label">Historical Metadata</h3>
                  <div className="timeline-item">
                    <div className="timeline-marker u-bg-accent-gold">
                      <Calendar className="u-w-3 u-h-3 u-text-white" />
                    </div>
                    <div className="timeline-info">
                      <p className="timeline-event">Initial Registration</p>
                      <p className="timeline-time">{new Date(person.created_at).toLocaleString()}</p>
                      <p className="timeline-detail u-text-xs u-text-text-muted">Account created and primary profile instantiated.</p>
                    </div>
                  </div>

                  <div className="timeline-item">
                    <div className="timeline-marker u-bg-emerald-500">
                      <Clock className="u-w-3 u-h-3 u-text-white" />
                    </div>
                    <div className="timeline-info">
                      <p className="timeline-event">Last System Sync</p>
                      <p className="timeline-time">{new Date(person.updated_at).toLocaleString()}</p>
                      <p className="timeline-detail u-text-xs u-text-text-muted">Most recent modification detected in institutional records.</p>
                    </div>
                  </div>

                  <div className="timeline-item">
                    <div className="timeline-marker u-bg-blue-500">
                      <Fingerprint className="u-w-3 u-h-3 u-text-white" />
                    </div>
                    <div className="timeline-info">
                      <p className="timeline-event">UUID Verification</p>
                      <p className="timeline-time u-font-mono u-text-10px">{person.uuid}</p>
                      <p className="timeline-detail u-text-xs u-text-text-muted">Unique identifier for cross-system institutional integrity.</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="security-portal-view slide-in-bottom">
                 <div className="drawer-section">
                    <h3 className="section-label u-text-accent-gold u-flex u-items-center u-gap-2">
                      <ShieldBan className="u-w-4 u-h-4" /> Confidential Access Control
                    </h3>
                    <p className="u-text-11px u-text-text-muted u-mb-4">You are initiating a restricted security credential reset. This action is logged for institutional audit.</p>
                    
                    <div className="auth-form-grid">
                      <div className="auth-input-group">
                        <label className="auth-label u-text-accent-gold">Selected Account</label>
                        <div className="u-flex u-items-center u-gap-2 u-text-11px u-font-mono u-opacity-80">
                           <User className="u-w-3 u-h-3" /> {formData.user_first_name} {formData.user_last_name} (@{formData.user_username})
                        </div>
                      </div>
                      
                      <div className="separator-premium u-my-4"></div>

                      <div className="auth-input-group u-relative">
                        <label className="auth-label">New Password</label>
                        <div className="u-relative">
                          <input 
                            type={showPassword ? "text" : "password"} 
                            className="premium-input-sm u-pr-10"
                            placeholder="Leave blank to keep current"
                            value={authFormData.password}
                            onChange={e => setAuthFormData({...authFormData, password: e.target.value})}
                          />
                          <button 
                            className="u-absolute u-right-3 u-top-half u-translate-y-neg-half u-text-text-muted u-hover-text-white"
                            onClick={() => setShowPassword(!showPassword)}
                          >
                            {showPassword ? <EyeOff className="u-w-4 u-h-4" /> : <Eye className="u-w-4 u-h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="auth-input-group">
                        <label className="auth-label">Confirm New Password</label>
                        <input 
                          type="password" 
                          className="premium-input-sm"
                          value={authFormData.confirmPassword}
                          onChange={e => setAuthFormData({...authFormData, confirmPassword: e.target.value})}
                        />
                      </div>
                    </div>

                    {authFeedback && (
                      <div className={`ft-feedback u-mt-4 ${authFeedback.type}`}>
                        {authFeedback.type === 'success' ? <ShieldCheck className="u-w-3 u-h-3" /> : <AlertCircle className="u-w-3 u-h-3" />}
                        {authFeedback.message}
                      </div>
                    )}

                    <PremiumButton 
                      className="u-mt-6"
                      variant="primary" 
                      fullWidth 
                      onClick={handleUpdateAuth}
                      loading={loading}
                      disabled={!authFormData.username}
                    >
                      <Save className="u-w-4 u-h-4 u-mr-2" /> Commit Security Changes
                    </PremiumButton>
                 </div>
              </div>
            )}
          </div>

          {/* Drawer Actions */}
          <div className="drawer-footer">
            {isEditing ? (
              <>
                <PremiumButton onClick={() => setIsEditing(false)} variant="glass" fullWidth>
                  <RotateCcw className="u-w-4 u-h-4 u-mr-2" /> Cancel
                </PremiumButton>
                <PremiumButton onClick={handleSave} variant="primary" fullWidth loading={loading}>
                  <Save className="u-w-4 u-h-4 u-mr-2" /> Save Changes
                </PremiumButton>
              </>
            ) : (
              <>
                <div className="u-flex u-gap-2 u-w-full">
                  <PremiumButton 
                    onClick={() => setView('audit')} 
                    variant="glass" 
                    className={`u-flex-1 ${view === 'audit' ? 'u-border-accent-gold u-text-accent-gold' : ''}`}
                    size="sm"
                  >
                    <History className="u-w-4 u-h-4 u-mr-2" /> Audit
                  </PremiumButton>
                  <PremiumButton 
                    onClick={() => setView(view === 'security' ? 'info' : 'security')} 
                    variant="glass" 
                    className={`u-flex-1 ${view === 'security' ? 'u-border-accent-gold u-text-accent-gold' : ''}`}
                    size="sm"
                  >
                    <KeyRound className="u-w-4 u-h-4 u-mr-2" /> {view === 'security' ? 'Info' : 'Security'}
                  </PremiumButton>
                </div>
                {view === 'info' && (
                  <PremiumButton onClick={() => setIsEditing(true)} variant="primary" fullWidth className="u-mt-2">
                    <Briefcase className="u-w-4 u-h-4 u-mr-2" /> Edit Account Details
                  </PremiumButton>
                )}
                {view !== 'info' && (
                  <PremiumButton onClick={() => setView('info')} variant="primary" fullWidth className="u-mt-2">
                    <User className="u-w-4 u-h-4 u-mr-2" /> Return to Details
                  </PremiumButton>
                )}
              </>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
