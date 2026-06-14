import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, User, Mail, Phone, MapPin, GraduationCap, Briefcase, ShieldCheck, ShieldAlert, History, Save, RotateCcw, Calendar, Clock, Fingerprint, BookOpen, UserCheck, AlertCircle, KeyRound, ShieldBan, Eye, EyeOff, Trash2, Loader2, RefreshCw, CreditCard } from 'lucide-react';
import GlassCard from '../Common/GlassCard';
import PremiumButton from '../Common/PremiumButton';
import { updateStudentProfile, updateTeacherProfile, assignSubjectToTeacher, assignFormToTeacher, updateUserAuth, getUser, listRoles, fetchTeacherLoad, deassignSubject, deassignForm } from '../../api/admin/people';
import {
  updateStudentProfile as vpUpdateStudentProfile,
  updateTeacherProfile as vpUpdateTeacherProfile
} from '../../api/teacher/vpAdmissions';
import { getSubjects, getForms, getTerms, getDepartments } from '../../api/admin/academics';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { PATHS } from '../../routes/paths';
import useTenantStore from '../../store/tenantStore';
import { apiGet } from '../../api/auth/client';
import './PersonDetailDrawer.css';

export default function PersonDetailDrawer({ person, onClose, role, onUpdateSuccess, isVP = false }) {
  const navigate = useNavigate();
  const { notify, confirm } = usePremiumNotification();
  const { schoolId } = useTenantStore();

  // Helper function to convert permission key to readable label
  const getPrettyPermissionLabel = (key) => {
    const labels = {
      'can_approve_users': 'Approve User Accounts',
      'can_manage_students': 'Manage Student Profiles',
      'can_manage_staff': 'Manage Staff Profiles',
      'can_deactivate_users': 'Deactivate User Accounts',
      'can_reset_passwords': 'Reset User Passwords',
      'can_manage_academics': 'Manage Academics & Curriculum',
      'can_assign_teachers': 'Assign Teachers to Classes',
      'can_manage_grading': 'Configure Grading Schemes',
      'can_manage_clearance': 'Manage Results Clearance',
      'can_export_data': 'Export School Data',
      'can_manage_disputes': 'Manage Academic Disputes',
      'can_view_finance': 'View Financial Data',
      'can_manage_finance': 'Manage Financial Transactions',
      'can_view_audit_logs': 'View System Audit Logs',
      'can_view_analytics': 'View Performance Analytics',
    };
    return labels[key] || key.replace(/_/g, ' ').replace(/^./, str => str.toUpperCase());
  };

  const getTeacherStatusLabel = (status) => {
    const labels = {
      ACTIVE: 'Active Duty',
      ON_LEAVE: 'Study Leave',
      SABBATICAL: 'Sabbatical',
      RESIGNED: 'Resigned / Terminated'
    };
    return labels[status] || status || 'Status Unknown';
  };

  const [view, setView] = useState('info'); // 'info', 'audit', 'finance', 'security', 'permissions'
  const [ledger, setLedger] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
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

  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);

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
      setSelectedRoleIds(person.roles?.map((r) => (typeof r === 'object' ? r.id : r)) || []);
      loadRoleOptions();

      if (!person.roles?.length && getUserLookupId()) {
        loadUserRoleAssignments();
      }

      if (role === 'STAFF') {
        fetchAcademics();
        loadTeacherData(person.id);
      }
      if (role === 'STUDENT') {
        fetchStudentLedger(person.admission_number);
      }
    }
  }, [person]);

  const fetchStudentLedger = async (admissionNumber) => {
    if (!admissionNumber) return;
    setLedgerLoading(true);
    try {
      const res = await apiGet(`/finance/ledgers/?search=${admissionNumber}`);
      const l = res?.results?.find(x => x.admission_number === admissionNumber) || (Array.isArray(res) ? res.find(x => x.admission_number === admissionNumber) : null);
      setLedger(l);
    } catch (e) {
      console.error('Failed to fetch ledger', e);
    } finally {
      setLedgerLoading(false);
    }
  };

  const loadTeacherData = async (tid) => {
    try {
      const load = await fetchTeacherLoad(tid);
      console.log(`[Diagnostic] Teacher Load Hydration for ID ${tid}:`, load);
      setTeacherLoad(load);
    } catch (e) {
      console.error('Failed to load teacher load', e);
    }
  };

  useEffect(() => {
    if (view === 'permissions' && role === 'STAFF' && selectedRoleIds.length === 0) {
      // Permissions view only available for staff with assigned roles
      setView('info');
    }
  }, [view, selectedRoleIds]);

  const handleRemoveAssignment = async (type, id) => {
    const isConfirmed = await confirm(
      "Confirm Removal",
      'Are you sure you want to remove this academic assignment? This cannot be undone.',
      { variant: 'danger' }
    );
    if (!isConfirmed) return;

    try {
      setAssignmentState(prev => ({ ...prev, submitting: true }));
      if (type === 'subject') {
        await deassignSubject(id);
      } else {
        await deassignForm(id);
      }
      notify('Assignment removed successfully.', 'success');
      // Refresh load
      loadTeacherData(person.id);
    } catch (e) {
      console.error('Failed to remove assignment', e);
      notify('Operation failed: ' + e.message, 'error');
    } finally {
      setAssignmentState(prev => ({ ...prev, submitting: false }));
    }
  };

  const fetchAcademics = async () => {
    try {
      const [s, f, t, d] = await Promise.all([getSubjects(), getForms(), getTerms(), getDepartments()]);
      setAcademics({
        subjects: s?.results || [],
        forms: f?.results || [],
        term: t?.results?.find(x => x.is_active) || null,
        departments: d?.results || []
      });
    } catch (err) {
      console.error('Academics lookup failed', err);
    }
  };

  const loadRoleOptions = async () => {
    setRolesLoading(true);
    try {
      const res = await listRoles('page_size=200');
      // Ensure we store an array of roles; API may return { results: [...] }
      setAvailableRoles(res?.results || []);
    } catch (err) {
      console.error('Failed to load role options', err);
    } finally {
      setRolesLoading(false);
    }
  };

  const getUserLookupId = () => {
    const userId = person?.user_uuid || person?.user_id || person?.uuid;
    console.debug('[PersonDetailDrawer] resolved user account identifier:', userId, { person });
    return userId;
  };

  const loadUserRoleAssignments = async () => {
    const userId = getUserLookupId();
    if (!userId) {
      console.debug('[PersonDetailDrawer] no user account identifier available for role assignments', { person });
      return;
    }

    try {
      const userData = await getUser(userId);
      setSelectedRoleIds((userData.roles || []).map((r) => Number(typeof r === 'object' ? r.id : r)).filter((id) => !Number.isNaN(id)));
    } catch (err) {
      console.error('Failed to load user role assignments', err);
    }
  };

  const toggleSelectedRole = (roleId) => {
    setSelectedRoleIds((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId]
    );
  };

  useEffect(() => {
    if (!person) return;
    // Load roles for assignment UI
    const loadRoles = async () => {
      try {
        setLoadingRoles(true);
        const data = await listRoles();
        // Normalize to array of role objects
        setAvailableRoles(data?.results || []);
      } catch (e) {
        console.error('Failed to load roles', e);
      } finally {
        setLoadingRoles(false);
      }
    };
    loadRoles();
  }, [person]);

  if (!person) return null;

  const assignedRoleNames = (Array.isArray(availableRoles) ? availableRoles
    .filter((roleOption) => selectedRoleIds.includes(roleOption.id))
    .map((roleOption) => roleOption.name) : []);




  const handleSave = async () => {
    setLoading(true);
    try {
      if (role === 'STUDENT') {
        const apiUpdateStudent = isVP ? vpUpdateStudentProfile : updateStudentProfile;
        await apiUpdateStudent(person.uuid, formData);
      } else {
        const apiUpdateTeacher = isVP ? vpUpdateTeacherProfile : updateTeacherProfile;
        await apiUpdateTeacher(person.uuid, formData);
      }
      const userId = getUserLookupId();
      if (userId) {
        await updateUserAuth(userId, { roles: selectedRoleIds.map((id) => Number(id)) });
      }
      setIsEditing(false);
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (err) {
      console.error('Failed to update profile', err);
      notify('Failed to save changes. Please check your network or try again.', 'error');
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
        const apiUpdateStudent = isVP ? vpUpdateStudentProfile : updateStudentProfile;
        await apiUpdateStudent(person.uuid, { is_active: newStatus });
      } else {
        const staffStatus = newStatus ? 'ACTIVE' : 'RESIGNED';
        const apiUpdateTeacher = isVP ? vpUpdateTeacherProfile : updateTeacherProfile;
        await apiUpdateTeacher(person.uuid, { is_active: newStatus, status: staffStatus });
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
      const apiUpdateTeacher = isVP ? vpUpdateTeacherProfile : updateTeacherProfile;
      await apiUpdateTeacher(person.uuid, { status: newStatus });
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
          school: schoolId,
          teacher: person.id,
          subject: assignmentState.targetId,
          form: assignmentState.subTargetId,
          term: academics.term.id
        });
      } else {
        await assignFormToTeacher({
          school: schoolId,
          teacher: person.id,
          form: assignmentState.targetId,
          term: academics.term.id
        });
      }
      setAssignmentState(prev => ({ ...prev, type: null, feedback: { type: 'success', message: 'Assignment saved.' } }));
      setTimeout(() => setAssignmentState(prev => ({ ...prev, feedback: null })), 3000);
    } catch (err) {
      let errorMsg = err.response?.data?.form || err.response?.data?.teacher || err.message || 'Assignment failed.';
      if (Array.isArray(errorMsg)) errorMsg = errorMsg[0];

      // Smart Troubleshooting Tip
      if (errorMsg.toLowerCase().includes('not assigned to this subject')) {
        errorMsg = `Troubleshooting Tip: The subject "${academics.subjects.find(s => s.id == assignmentState.targetId)?.name}" must be added to the curriculum for "${academics.forms.find(f => f.id == assignmentState.subTargetId)?.name}" in the Academics Manager first.`;
        setAssignmentState(prev => ({
          ...prev,
          feedback: {
            type: 'error',
            message: errorMsg,
            action: () => {
              onClose(); // Close drawer
              navigate(`${PATHS.ADMIN.ACADEMICS_BASE}?tab=subjects`); // Route to curriculum portal
            }
          }
        }));
        return;
      }

      setAssignmentState(prev => ({ ...prev, feedback: { type: 'error', message: errorMsg } }));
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

      const userId = getUserLookupId();
      if (!userId) throw new Error('Unable to resolve user account identifier.');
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
  // Assign a role to the person
  const handleAssignRole = async () => {
    if (!selectedRoleId) {
      notify('Please select a role to assign.', 'error');
      return;
    }
    setSavingAssignment(true);
    try {
      // Combine existing selected roles with the new role, ensuring uniqueness
      const selectedId = Number(selectedRoleId);
      if (!selectedId) throw new Error('Unable to resolve a valid role identifier.');
      const newRoles = Array.from(new Set([...
        selectedRoleIds.map((id) => Number(id)),
        selectedId
      ]));
      const userId = getUserLookupId();
      if (!userId) throw new Error('Unable to resolve user account identifier.');
      await updateUserAuth(userId, { roles: newRoles });
      setSelectedRoleIds(newRoles);
      setSelectedRoleId(null);
      notify('Role assigned successfully.', 'success');
    } catch (e) {
      console.error('Failed to assign role', e);
      notify('Failed to assign role.', 'error');
    } finally {
      setSavingAssignment(false);
    }
  };


  const drawerContent = (
    <div className="drawer-overlay person-detail-drawer" onClick={onClose}>
      <div className="drawer-content-wrapper" onClick={e => e.stopPropagation()}>
        <GlassCard className="drawer-card person-detail-drawer__card" hover={false}>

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
                {role === 'STAFF' && (
                  <span className={`teacher-status-tag ${(formData.status || person.status || 'unknown').toLowerCase()}`}>
                    {getTeacherStatusLabel(formData.status || person.status)}
                  </span>
                )}
              </div>
            </div>
            <button className="drawer-close-btn" onClick={onClose}>
              <X className="drawer-close-icon" />
            </button>
          </div>

          <div className="drawer-tabs">
            <button 
              className={`drawer-tab-btn ${view === 'info' ? 'active' : ''}`}
              onClick={() => setView('info')}
            >
              Profile Info
            </button>
            <button 
              className={`drawer-tab-btn ${view === 'security' ? 'active' : ''}`}
              onClick={() => setView('security')}
            >
              Security
            </button>
            <button 
              className={`drawer-tab-btn ${view === 'audit' ? 'active' : ''}`}
              onClick={() => setView('audit')}
            >
              Audit
            </button>
          </div>

          {/* Drawer Body */}
          <div className="drawer-body">
            {view === 'security' ? (
              <div className="drawer-section slide-in-bottom">
                <div className="drawer-security-header">
                  <div className="drawer-security-icon-wrapper">
                    <ShieldBan className="drawer-security-icon" />
                  </div>
                  <div>
                    <h3 className="section-label drawer-section-title">Security &amp; Authentication</h3>
                    <p className="drawer-security-desc">Manage access credentials and security policies</p>
                  </div>
                </div>

                <div className="drawer-form-stack">
                  <div className="drawer-form-subgroup">
                    <label className="drawer-form-label">Reset Password</label>
                    <div className="drawer-password-field">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        className="premium-input-sm"
                        placeholder="New Password"
                        value={authFormData.password}
                        onChange={(e) => setAuthFormData(prev => ({ ...prev, password: e.target.value }))}
                      />
                      <button
                        type="button"
                        className="drawer-password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </div>

                  <div className="drawer-form-subgroup">
                    <label className="drawer-form-label">Confirm Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="premium-input-sm"
                      placeholder="Confirm New Password"
                      value={authFormData.confirmPassword}
                      onChange={(e) => setAuthFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                    />
                  </div>

                  {authFeedback && (
                    <div className={`ft-feedback ${authFeedback.type} drawer-feedback-mt`}>
                      {authFeedback.type === 'success' ? <ShieldCheck className="drawer-icon-xs" /> : <AlertCircle className="drawer-icon-xs" />}
                      {authFeedback.message}
                    </div>
                  )}

                  <PremiumButton
                    variant="primary"
                    size="sm"
                    className="drawer-feedback-mt"
                    fullWidth
                    onClick={handleUpdateAuth}
                    loading={loading}
                    disabled={!authFormData.password || !authFormData.confirmPassword}
                  >
                    <KeyRound className="drawer-btn-icon" />
                    Force Password Reset
                  </PremiumButton>
                </div>
              </div>
            ) : view === 'info' ? (
              <>
                {/* Status Section */}
                <div className="drawer-section">
                  <div className="drawer-status-bar">
                    {role === 'STUDENT' ? (
                      <div
                        className={`status-pill ${formData.is_active ? 'active' : 'inactive'}`}
                        onClick={handleToggleStatus}
                        title="Click to toggle account status"
                      >
                        {formData.is_active ? <ShieldCheck className="drawer-icon-xs" style={{marginRight:'4px'}} /> : <ShieldAlert className="drawer-icon-xs" style={{marginRight:'4px'}} />}
                        {formData.is_active ? 'Active Institution Status' : 'Inactive / Access Denied'}
                      </div>
                    ) : (
                      <div className="drawer-status-controls">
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
                          <div className="drawer-status-sync">
                            <Loader2 className="drawer-status-sync-icon" />
                            <span className="drawer-status-sync-label">Syncing...</span>
                          </div>
                        )}

                        {statusError && !statusUpdating && (
                          <div className="drawer-status-retry" onClick={() => handleStatusChange(statusError)}>
                            <RefreshCw className="drawer-status-retry-icon" />
                            <span className="drawer-status-retry-label">Retry?</span>
                          </div>
                        )}

                        {!formData.is_active && !statusUpdating && !statusError && (
                          <ShieldAlert className="drawer-status-locked-icon" title="Account Locked" />
                        )}
                      </div>
                    )}
                    <div className="role-tag">{role}</div>
                  </div>
                </div>

                {/* Account Details */}
                <div className="drawer-section">
                  <div className="drawer-section-header">
                    <h3 className="section-label drawer-section-title">Account Details</h3>
                  </div>

                  {isEditing ? (
                    <div className="drawer-form-stack">
                      {/* Name Fields */}
                      <div className="drawer-form-group">
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">First Name</label>
                          <input
                            className="premium-input-sm"
                            value={formData.user_first_name || ''}
                            onChange={e => setFormData({ ...formData, user_first_name: e.target.value })}
                            placeholder="First Name"
                          />
                        </div>
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Last Name</label>
                          <input
                            className="premium-input-sm"
                            value={formData.user_last_name || ''}
                            onChange={e => setFormData({ ...formData, user_last_name: e.target.value })}
                            placeholder="Last Name"
                          />
                        </div>
                      </div>

                      <div className="drawer-form-subgroup">
                        <label className="drawer-form-label">Other Names (Optional)</label>
                        <input
                          className="premium-input-sm"
                          value={formData.user_other_names || ''}
                          onChange={e => setFormData({ ...formData, user_other_names: e.target.value })}
                          placeholder="Other Names"
                        />
                      </div>

                      {/* Account Fields */}
                      <div className="drawer-form-group">
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Username</label>
                          <input
                            className="premium-input-sm"
                            value={formData.user_username || ''}
                            onChange={e => setFormData({ ...formData, user_username: e.target.value })}
                            placeholder="Username"
                          />
                        </div>
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Email Address</label>
                          <input
                            className="premium-input-sm"
                            value={formData.user_email || ''}
                            onChange={e => setFormData({ ...formData, user_email: e.target.value })}
                            placeholder="Email Address"
                          />
                        </div>
                      </div>

                      <div className="drawer-form-group">
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">User Role</label>
                          <select
                            className="premium-input-sm"
                            value={formData.user_role}
                            onChange={e => setFormData({ ...formData, user_role: e.target.value })}
                          >
                            <option value="STUDENT">Student</option>
                            <option value="TEACHER">Staff / Teacher</option>
                            <option value="ADMIN">Administrator</option>
                          </select>
                        </div>
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Approval Status</label>
                          <select
                            className="premium-input-sm"
                            value={formData.user_is_approved}
                            onChange={e => setFormData({ ...formData, user_is_approved: e.target.value === 'true' })}
                          >
                            <option value="true">Approved</option>
                            <option value="false">Pending Approval</option>
                          </select>
                        </div>
                      </div>

                      <div className="drawer-form-mt">
                        <label className="drawer-form-label">Assigned School Roles</label>
                        {rolesLoading ? (
                          <div className="drawer-muted-text">Loading available roles...</div>
                        ) : availableRoles.length === 0 ? (
                          <div className="drawer-muted-text">No custom roles are defined yet.</div>
                        ) : (
                          <div className="drawer-roles-grid">
                            {availableRoles.map((roleOption) => (
                              <label key={roleOption.id} className="drawer-role-check-label">
                                <input
                                  type="checkbox"
                                  checked={selectedRoleIds.includes(roleOption.id)}
                                  onChange={() => toggleSelectedRole(roleOption.id)}
                                  disabled={loading}
                                />
                                <span>{roleOption.name}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Contact & Gender */}
                      <div className="drawer-form-divider">
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Personal Contact</label>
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
                        <div className="drawer-form-subgroup">
                          <label className="drawer-form-label">Gender</label>
                          <select
                            className="premium-input-sm"
                            value={formData.gender}
                            onChange={e => setFormData({ ...formData, gender: e.target.value })}
                          >
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="drawer-form-stack">
                      <div className="contact-item">
                        <User className="drawer-icon-sm drawer-icon-gold" />
                        <span>{person.user_first_name} {person.user_last_name} {person.user_other_names ? `(${person.user_other_names})` : ''}</span>
                      </div>
                      <div className="contact-item">
                        <Mail className="drawer-icon-sm drawer-icon-gold" />
                        <span>{person.user_email || person.email}</span>
                      </div>
                      <div className="contact-item">
                        <Fingerprint className="drawer-icon-sm drawer-icon-gold" />
                        <span>Handle: @{person.user_username}</span>
                      </div>
                      <div className="contact-item">
                        <Phone className="drawer-icon-sm drawer-icon-gold" />
                        <span>{role === 'STUDENT' ? (formData.guardian_phone || 'No phone') : (formData.phone_number || 'No phone')}</span>
                      </div>
                      <div className="contact-item">
                        <ShieldCheck className="drawer-icon-sm drawer-icon-gold" />
                        <span>{formData.user_is_approved ? 'Verified Access' : 'Awaiting Approval'}</span>
                      </div>
                      <div className="contact-item">
                        <ShieldCheck className="drawer-icon-sm drawer-icon-gold" />
                        <span>{assignedRoleNames.length > 0 ? assignedRoleNames.join(', ') : 'No custom roles assigned'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Academic / Professional Details */}
                <div className="drawer-section">
                  <h3 className="section-label">{role === 'STUDENT' ? 'Academic Placement' : 'Professional Record'}</h3>
                  <div className="info-modern-list">
                    <div className="info-row">
                      <span className="info-label">Department</span>
                      {isEditing ? (
                        <select
                          className="premium-input-sm text-right"
                          value={formData.department || ''}
                          onChange={e => setFormData({ ...formData, department: e.target.value })}
                        >
                          <option value="">Unassigned</option>
                          {academics.departments?.map(dept => (
                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="info-value">{person.department_name || 'Unassigned'}</span>
                      )}
                    </div>
                    {role === 'STUDENT' ? (
                      <>
                        <div className="info-row">
                          <span className="info-label">Current Form</span>
                          <span className="info-value">{person.form_name || 'N/A'}</span>
                        </div>
                        <div className="info-row">
                          <span className="info-label">Alma Mater</span>
                          {isEditing ? (
                            <input
                              className="premium-input-sm text-right"
                              value={formData.previous_school || ''}
                              onChange={e => setFormData({ ...formData, previous_school: e.target.value })}
                              placeholder="Previous School"
                            />
                          ) : (
                            <span className="info-value">{formData.previous_school || 'N/A'}</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="info-row">
                           <span className="info-label">Qualification</span>
                          {isEditing ? (
                            <select
                              className="premium-input-sm text-right"
                              value={formData.qualification}
                              onChange={e => setFormData({ ...formData, qualification: e.target.value })}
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
                        <div className="info-row">
                           <span className="info-label">Specialization</span>
                          {isEditing ? (
                            <select
                              className="premium-input-sm text-right"
                              value={formData.specialization}
                              onChange={e => setFormData({ ...formData, specialization: e.target.value })}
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
                    <h3 className="section-label drawer-load-header">
                      <span>Current Teaching Load</span>
                      <span className="drawer-load-term">{academics.term?.term.replace('_', ' ')}</span>
                    </h3>

                    <div className="load-grid">
                      {teacherLoad.subjects.length > 0 || teacherLoad.forms.length > 0 ? (
                        <>
                          {teacherLoad.subjects.map(s => (
                            <div key={`s-${s.id}`} className="load-item">
                              <BookOpen className="drawer-load-icon" />
                              <span>{s.subject_name}</span>
                              <button onClick={() => handleRemoveAssignment('subject', s.id)} className="drawer-load-remove-btn">
                                <Trash2 className="drawer-load-remove-icon" />
                              </button>
                            </div>
                          ))}
                          {teacherLoad.forms.map(f => (
                            <div key={`f-${f.id}`} className="load-item">
                              <UserCheck className="drawer-load-icon" />
                              <span>Form Master: {f.form_name}</span>
                              <button onClick={() => handleRemoveAssignment('form', f.id)} className="drawer-load-remove-btn">
                                <Trash2 className="drawer-load-remove-icon" />
                              </button>
                            </div>
                          ))}
                        </>
                      ) : (
                        <p className="drawer-load-empty">No active teaching load assigned for this term.</p>
                      )}
                    </div>
                  </div>
                )}

                {/* TEACHER ONLY - Assignment Controls */}
                {role === 'STAFF' && (
                  <div className="drawer-section assignment-controls slide-in-bottom">
                    <h3 className="section-label drawer-assignment-header">
                      <span>Quick Assignments</span>
                      {/* Role Assignment */}
                      <div className="drawer-role-assignment">
                        <select
                          value={selectedRoleId || ''}
                          onChange={(e) => setSelectedRoleId(e.target.value ? Number(e.target.value) : null)}
                          disabled={loadingRoles || savingAssignment}
                          className="premium-input-sm"
                        >
                          <option value="">Select Role</option>
                          {availableRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                        <PremiumButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleAssignRole}
                          disabled={!selectedRoleId || loadingRoles || savingAssignment}
                          loading={savingAssignment}
                        >
                          Assign Role
                        </PremiumButton>
                      </div>
                      <span className="drawer-load-term">{academics.term?.term.replace('_', ' ')}</span>
                    </h3>

                    {/* Assignment Toggle Buttons */}
                    <div className="drawer-assignment-actions">
                      <button
                        className={`ft-action-btn ${assignmentState.type === 'subject' ? 'active' : ''}`}
                        onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'subject' ? null : 'subject', feedback: null }))}
                      >
                        <BookOpen className="drawer-icon-sm" /> Assign Subject
                      </button>
                      <button
                        className={`ft-action-btn ${assignmentState.type === 'form' ? 'active' : ''}`}
                        onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'form' ? null : 'form', feedback: null }))}
                      >
                        <UserCheck className="drawer-icon-sm" /> Appoint Form Tutor
                      </button>
                    </div>

                    {/* Subject Assignment Form */}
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

                    {/* Form Tutor Assignment Form */}
                    {assignmentState.type === 'form' && (
                      <div className="ft-form-compact slide-in-bottom">
                        <p className="drawer-form-tutor-hint">Assign {person.user_first_name} as the primary Form Tutor for selected class.</p>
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

                    {/* Feedback Message */}
                    {assignmentState.feedback && (
                      <div className={`ft-feedback ${assignmentState.feedback.type}`}>
                        {assignmentState.feedback.type === 'success' ? (
                          <ShieldCheck className="drawer-icon-xs" />
                        ) : (
                          <AlertCircle className="drawer-icon-xs" />
                        )}
                        {assignmentState.feedback.message}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="drawer-coming-soon">
                View "{view}" coming soon or restricted.
              </div>
            )}
          </div>

          {/* Drawer Actions / Footer */}
          <div className="drawer-footer">
            {view === 'info' && (
              isEditing ? (
                <>
                  <PremiumButton variant="secondary" size="sm" onClick={() => setIsEditing(false)} disabled={loading}>
                    <RotateCcw className="drawer-btn-icon" /> Cancel
                  </PremiumButton>
                  <PremiumButton variant="primary" size="sm" onClick={handleSave} loading={loading}>
                    <Save className="drawer-btn-icon" /> Save Changes
                  </PremiumButton>
                </>
              ) : (
                <PremiumButton variant="secondary" size="sm" className="drawer-btn-ml-auto" onClick={() => setIsEditing(true)}>
                  <Briefcase className="drawer-btn-icon" /> Edit Profile
                </PremiumButton>
              )
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );

  return createPortal(drawerContent, document.body);
}
