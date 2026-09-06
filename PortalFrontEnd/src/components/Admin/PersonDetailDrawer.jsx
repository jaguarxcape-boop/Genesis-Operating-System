import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, User, Mail, Phone, Briefcase, ShieldCheck, ShieldAlert, History, Save, RotateCcw, Fingerprint, BookOpen, UserCheck, AlertCircle, KeyRound, ShieldBan, Eye, EyeOff, Trash2, Loader2, RefreshCw, CreditCard, Lock } from 'lucide-react';
import GlassCard from '../Common/GlassCard';
import PremiumButton from '../Common/PremiumButton';
import PremiumModal from '../Common/PremiumModal';
import { updateStudentProfile, updateTeacherProfile, assignSubjectToTeacher, assignFormToTeacher, updateUserAuth, getUser, listRoles, fetchTeacherLoad, deassignSubject, deassignForm } from '../../api/admin/people';
import {
  updateStudentProfile as vpUpdateStudentProfile,
  updateTeacherProfile as vpUpdateTeacherProfile
} from '../../api/staff/vpAdmissions';
import { getSubjects, getForms, getTerms, getDepartments } from '../../api/admin/academics';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';
import useTenantStore from '../../store/tenantStore';
import useCashierStore from '../../store/cashierStore';

import { apiGet } from '../../api/auth/client';
import { API_BASE_URL } from '../../api/config';
import './PersonDetailDrawer.css';

/**
 * Extracts the most actionable server message from an API error.
 * Handles DRF field errors ({user_email: [...]}), {detail: ...} payloads,
 * and the Error.message produced by the api client.
 */
const extractErrorMessage = (err) => {
  const fallback = 'Failed to save changes. Please check your network or try again.';
  const data = err?.data;
  if (data) {
    if (typeof data === 'string') return data || fallback;
    if (data.detail) return Array.isArray(data.detail) ? (data.detail[0] || fallback) : data.detail;
    const keys = Object.keys(data);
    for (const key of keys) {
      if (['status', 'code', 'technical_details'].includes(key)) continue;
      const val = data[key];
      if (val === null || val === undefined || val === '') continue;
      const msg = Array.isArray(val) ? val[0] : val;
      if (typeof msg !== 'string' || !msg.trim()) continue;
      if (key === 'non_field_errors') return msg;
      const label = key.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
      return `${label}: ${msg}`;
    }
  }
  return err?.message || fallback;
};

export default function PersonDetailDrawer({ person, onClose, role, onUpdateSuccess, isVP = false, initialView = 'info' }) {
  const navigate = useNavigate();
  const { notify, confirm } = usePremiumNotification();
  const { schoolId } = useTenantStore();
  const { openSession } = useCashierStore();
  const [inlineFloat, setInlineFloat] = useState(0);
  const [inlineSessionLoading, setInlineSessionLoading] = useState(false);

  const { user, accessToken } = useAuthStore();

  const permissions = user?.permissions || [];
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const hasPerm = (key) => isSuperOrAdmin || permissions.includes(key);

  const canManageStudent = hasPerm('students.manage_admissions_records') || hasPerm('students.manage_student_records') || hasPerm('accounts.manage_admissions');
  const canManageStaff = hasPerm('staff.manage_staff') || hasPerm('staff.manage_staff_records');

  const targetIsStudent = role === 'STUDENT' || person?.role === 'STUDENT' || Boolean(person?.admission_number);
  const targetIsStaff = role === 'STAFF' || person?.role === 'STAFF' || person?.role === 'TEACHER' || Boolean(person?.employee_id);

  const isSelf = Boolean(person && user && (person.id === user.id || person.uuid === user.uuid || person.username === user.username));
  const targetIsAdmin = Boolean(person && (person.role === 'ADMIN' || person.is_superuser));

  const canEditTargetPerson = (!isSelf || isSuperOrAdmin) && (!targetIsAdmin || isSuperOrAdmin) && ((targetIsStudent && canManageStudent) || (targetIsStaff && canManageStaff));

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

  const [view, setView] = useState(initialView); // 'info', 'security', 'finance'
  const [ledger, setLedger] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  
  // Payment Form State
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState(null);

  const fetchLedger = async () => {};
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({});
  const [loading, setLoading] = useState(false);

  // Academics Lookups for Shortcuts
  const [academics, setAcademics] = useState({ subjects: [], forms: [], term: null });
  const [academicsLoading, setAcademicsLoading] = useState(false);
  const [assignmentState, setAssignmentState] = useState({
    type: null, // 'subject' or 'form'
    targetId: '',
    subTargetId: '', // For subject mapping (formId)
    submitting: false,
    feedback: null
  });
  const [teacherLoad, setTeacherLoad] = useState({ subjects: [], forms: [] });
  const [showArchivedAssignments, setShowArchivedAssignments] = useState(false);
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
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authFeedback, setAuthFeedback] = useState(null);

  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);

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
      setView(initialView);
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
        fetchAcademics();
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
      loadTeacherData(person.id);
    } catch (e) {
      console.error('Failed to remove assignment', e);
      notify('Operation failed: ' + e.message, 'error');
    } finally {
      setAssignmentState(prev => ({ ...prev, submitting: false }));
    }
  };

  const fetchAcademics = async () => {
    setAcademicsLoading(true);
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
    } finally {
      setAcademicsLoading(false);
    }
  };

  const loadRoleOptions = async () => {
    setRolesLoading(true);
    try {
      const res = await listRoles('page_size=200');
      setAvailableRoles(res?.results || []);
    } catch (err) {
      console.error('Failed to load role options', err);
    } finally {
      setRolesLoading(false);
    }
  };

  const getUserLookupId = () => {
    const candidate = person?.user_uuid || (typeof person?.user === 'object' ? person.user?.uuid : null);
    if (candidate && typeof candidate === 'string') return candidate;
    if (person?.uuid && typeof person.uuid === 'string' && !person.user_id) return person.uuid;
    return null;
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
    const loadRoles = async () => {
      try {
        setLoadingRoles(true);
        const data = await listRoles();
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

  const assignedRoles = (Array.isArray(availableRoles) ? availableRoles
    .filter((roleOption) => selectedRoleIds.includes(roleOption.id)) : []);

  const activeTermId = academics?.term?.id;
  const activeSubjects = (teacherLoad.subjects || []).filter((s) => !activeTermId || s.term === activeTermId);
  const archivedSubjects = (teacherLoad.subjects || []).filter((s) => activeTermId && s.term !== activeTermId);
  const activeForms = (teacherLoad.forms || []).filter((f) => !activeTermId || f.term === activeTermId);
  const archivedForms = (teacherLoad.forms || []).filter((f) => activeTermId && f.term !== activeTermId);
  const archivedCount = archivedSubjects.length + archivedForms.length;

  const handleSave = async () => {
    if (!canEditTargetPerson) {
      notify('Security Clearance Violation: You do not have permission to modify this record type.', 'error');
      return;
    }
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
      if (userId && selectedRoleIds.length > 0) {
        try {
          await updateUserAuth(userId, { roles: selectedRoleIds.map((id) => Number(id)) });
        } catch (authErr) {
          console.warn('[PersonDetailDrawer] User role sync failed:', authErr);
        }
      }
      setIsEditing(false);
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (err) {
      console.error('Failed to update profile', err);
      notify(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    const newStatus = !formData.is_active;
    setFormData({ ...formData, is_active: newStatus });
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
      setFormData({ ...formData, is_active: !newStatus });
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
      setFormData({ ...formData, status: person.status });
      setStatusError(newStatus);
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

      if (errorMsg.toLowerCase().includes('not assigned to this subject')) {
        errorMsg = `Troubleshooting Tip: The subject "${academics.subjects.find(s => s.id == assignmentState.targetId)?.name}" must be added to the curriculum for "${academics.forms.find(f => f.id == assignmentState.subTargetId)?.name}" in the Academics Manager first.`;
        setAssignmentState(prev => ({
          ...prev,
          feedback: {
            type: 'error',
            message: errorMsg,
            action: () => {
              onClose();
              navigate(`${PATHS.ADMIN.ACADEMICS_BASE}?tab=subjects`);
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
      const payload = { password: authFormData.password };
      const userId = getUserLookupId();
      if (!userId) throw new Error('Unable to resolve user account identifier.');
      await updateUserAuth(userId, payload);
      setAuthFeedback({ type: 'success', message: 'Password updated successfully!' });
      setAuthFormData(prev => ({ ...prev, password: '', confirmPassword: '' }));
      if (onUpdateSuccess) onUpdateSuccess();
    } catch (err) {
      setAuthFeedback({ type: 'error', message: 'Failed to update password. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveRole = async (roleId, roleName) => {
    const isConfirmed = await confirm(
      'Remove Role Assignment',
      `Are you sure you want to remove the role "${roleName}" from ${person.user_first_name || person.first_name}?`,
      { variant: 'danger' }
    );
    if (!isConfirmed) return;

    setSavingAssignment(true);
    try {
      const updatedRoles = selectedRoleIds.filter((id) => Number(id) !== Number(roleId));
      const userId = getUserLookupId();
      if (!userId) throw new Error('Unable to resolve user account identifier.');
      await updateUserAuth(userId, { roles: updatedRoles });
      setSelectedRoleIds(updatedRoles);
      notify(`Role "${roleName}" removed successfully.`, 'success');
    } catch (e) {
      console.error('Failed to remove role', e);
      notify('Failed to remove role. Please try again.', 'error');
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleAssignRole = async () => {
    if (!selectedRoleId) {
      notify('Please select a role to assign.', 'error');
      return;
    }
    const selectedId = Number(selectedRoleId);
    if (!selectedId) {
      notify('Unable to resolve a valid role identifier.', 'error');
      return;
    }
    const targetRole = availableRoles.find((r) => r.id === selectedId);
    if (targetRole && targetRole.is_assignable === false) {
      notify(targetRole.out_of_plan_reason || 'This role contains capabilities outside your active subscription plan.', 'error');
      return;
    }
    setSavingAssignment(true);
    try {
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
      notify(e.message || 'Failed to assign role.', 'error');
    } finally {
      setSavingAssignment(false);
    }
  };

  // --- View Tab Config ---
  const tabs = [
    { id: 'info', label: 'Profile', icon: <User size={14} /> },
    { id: 'security', label: 'Security', icon: <Lock size={14} /> },
  ];

  const drawerContent = (
    <div className="pdd-overlay" onClick={onClose}>
      <div className="pdd-wrapper" onClick={e => e.stopPropagation()}>
        <GlassCard className="pdd-card" hover={false}>

          {/* ── Header ── */}
          <div className="pdd-header">
            <div className="pdd-title-group">
              <div className="pdd-avatar">
                {person.user_first_name?.[0] || person.first_name?.[0] || 'U'}
              </div>
              <div className="pdd-title-text">
                <h2 className="pdd-name">
                  {person.user_first_name || person.first_name} {person.user_last_name || person.last_name}
                </h2>
                <p className="pdd-id">
                  {role === 'STUDENT'
                    ? `Admission ID: ${person.admission_number || 'N/A'}`
                    : `Employee ID: ${person.employee_id || 'N/A'}`}
                </p>
                {role === 'STAFF' && (
                  <>
                    <span className={`pdd-status-tag pdd-status-tag--${(formData.status || person.status || 'unknown').toLowerCase()}`}>
                      {getTeacherStatusLabel(formData.status || person.status)}
                    </span>
                    <span className="pdd-role-tag" style={{ marginLeft: '8px' }}>
                      {(formData.staff_category || person.staff_category) === 'NON_TEACHING' ? 'Non-Teaching Staff' : 'Teaching Staff'}
                    </span>
                  </>
                )}
              </div>
            </div>
            <button className="pdd-close-btn" onClick={onClose} aria-label="Close drawer">
              <X size={20} />
            </button>
          </div>

          {/* ── Tab Navigation ── */}
          <div className="pdd-tab-nav">
            {tabs.map(tab => (
              <button
                key={tab.id}
                className={`pdd-tab-btn${view === tab.id ? ' pdd-tab-btn--active' : ''}`}
                onClick={() => setView(tab.id)}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* ── Body ── */}
          <div className="pdd-body">

            {/* ════════ INFO VIEW ════════ */}
            {view === 'info' && (
              <>
                {/* Status Section */}
                <div className="pdd-section">
                  <div className="pdd-status-bar">
                    {role === 'STUDENT' ? (
                      <button
                        className={`pdd-status-pill pdd-status-pill--${formData.is_active ? 'active' : 'inactive'}`}
                        onClick={handleToggleStatus}
                        title="Click to toggle account status"
                      >
                        {formData.is_active
                          ? <ShieldCheck size={12} />
                          : <ShieldAlert size={12} />}
                        {formData.is_active ? 'Active Institution Status' : 'Inactive / Access Denied'}
                      </button>
                    ) : (
                      <div className="pdd-staff-status-row">
                        <select
                          className={`pdd-status-select pdd-status-select--${(formData.status || '').toLowerCase()}`}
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
                          <div className="pdd-sync-badge">
                            <Loader2 size={12} className="pdd-spin" />
                            <span>Syncing…</span>
                          </div>
                        )}

                        {statusError && !statusUpdating && (
                          <button
                            className="pdd-retry-badge"
                            onClick={() => handleStatusChange(statusError)}
                          >
                            <RefreshCw size={12} />
                            <span>Retry?</span>
                          </button>
                        )}

                        {!formData.is_active && !statusUpdating && !statusError && (
                          <ShieldAlert size={16} className="pdd-locked-icon" title="Account Locked" />
                        )}
                      </div>
                    )}
                    <span className="pdd-role-tag">{role}</span>
                  </div>
                </div>

                {/* Account Details */}
                <div className="pdd-section">
                  <div className="pdd-section-header-row">
                    <h3 className="pdd-section-label">Account Details</h3>
                  </div>

                  {isEditing ? (
                    <div className="pdd-edit-form">
                      {/* Name Fields */}
                      <div className="pdd-form-grid pdd-form-grid--2">
                        <div className="pdd-field">
                          <label className="pdd-field-label">First Name</label>
                          <input
                            className="pdd-input"
                            value={formData.user_first_name || ''}
                            onChange={e => setFormData({ ...formData, user_first_name: e.target.value })}
                            placeholder="First Name"
                          />
                        </div>
                        <div className="pdd-field">
                          <label className="pdd-field-label">Last Name</label>
                          <input
                            className="pdd-input"
                            value={formData.user_last_name || ''}
                            onChange={e => setFormData({ ...formData, user_last_name: e.target.value })}
                            placeholder="Last Name"
                          />
                        </div>
                      </div>

                      <div className="pdd-field">
                        <label className="pdd-field-label">Other Names (Optional)</label>
                        <input
                          className="pdd-input"
                          value={formData.user_other_names || ''}
                          onChange={e => setFormData({ ...formData, user_other_names: e.target.value })}
                          placeholder="Other Names"
                        />
                      </div>

                      {/* Account Fields */}
                      <div className="pdd-form-grid pdd-form-grid--2">
                        <div className="pdd-field">
                          <label className="pdd-field-label">Username</label>
                          <input
                            className="pdd-input"
                            value={formData.user_username || ''}
                            onChange={e => setFormData({ ...formData, user_username: e.target.value })}
                            placeholder="Username"
                          />
                        </div>
                        <div className="pdd-field">
                          <label className="pdd-field-label">Email Address</label>
                          <input
                            className="pdd-input"
                            value={formData.user_email || ''}
                            onChange={e => setFormData({ ...formData, user_email: e.target.value })}
                            placeholder="Email Address"
                          />
                        </div>
                      </div>

                      <div className="pdd-form-grid pdd-form-grid--2">
                        <div className="pdd-field">
                          <label className="pdd-field-label">System Identity (Base Role)</label>
                          <div className="pdd-info-value" style={{ padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', color: '#94a3b8' }}>
                            {formData.user_role === 'STAFF' ? 'Staff / Teacher' : formData.user_role === 'ADMIN' ? 'Administrator' : 'Student'}
                            <span style={{ display: 'block', fontSize: '0.75rem', opacity: 0.7, marginTop: '2px' }}>Locked after creation</span>
                          </div>
                        </div>
                        <div className="pdd-field">
                          <label className="pdd-field-label">Approval Status</label>
                          <select
                            className="pdd-input"
                            value={formData.user_is_approved}
                            onChange={e => setFormData({ ...formData, user_is_approved: e.target.value === 'true' })}
                          >
                            <option value="true">Approved</option>
                            <option value="false">Pending Approval</option>
                          </select>
                        </div>
                      </div>

                      {role === 'STAFF' && (
                      <div className="pdd-field">
                        <label className="pdd-field-label">Assigned School Roles</label>
                        {rolesLoading ? (
                          <div className="pdd-roles-loading">
                            <Loader2 size={16} className="pdd-spin" />
                            <span>Loading available roles…</span>
                          </div>
                        ) : availableRoles.filter(roleOption => roleOption.slug === 'accountant').length === 0 ? (
                          <p className="pdd-muted-text">No custom roles are defined yet.</p>
                        ) : (
                          <div className="pdd-roles-checklist">
                            {availableRoles
                              .filter(roleOption => roleOption.slug === 'accountant')
                              .map((roleOption) => (
                                <label key={roleOption.id} className="pdd-role-check-item">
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
                    )}

                      {/* Contact & Gender */}
                      <div className="pdd-form-grid pdd-form-grid--2 pdd-form-divider-top">
                        <div className="pdd-field">
                          <label className="pdd-field-label">Personal Contact</label>
                          <input
                            className="pdd-input"
                            value={role === 'STUDENT' ? (formData.guardian_phone || '') : (formData.phone_number || '')}
                            onChange={e => setFormData(prev => ({
                              ...prev,
                              [role === 'STUDENT' ? 'guardian_phone' : 'phone_number']: e.target.value
                            }))}
                            placeholder="Contact Phone"
                          />
                        </div>
                        <div className="pdd-field">
                          <label className="pdd-field-label">Gender</label>
                          <select
                            className="pdd-input"
                            value={formData.gender}
                            onChange={e => setFormData({ ...formData, gender: e.target.value })}
                          >
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                          </select>
                        </div>
                      </div>

                      {role === 'STUDENT' && (
                        <div className="pdd-field" style={{ marginTop: '0.75rem' }}>
                          <label className="pdd-field-label">Guardian Email</label>
                          <input
                            className="pdd-input"
                            type="email"
                            value={formData.guardian_email || ''}
                            onChange={e => setFormData(prev => ({ ...prev, guardian_email: e.target.value }))}
                            placeholder="parent@example.com"
                          />
                          {formData.is_guardian_email_verified && (
                            <p className="pdd-muted-text" style={{ color: '#16a34a', marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <ShieldCheck size={13} /> Guardian email verified
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pdd-contact-grid">
                      <div className="pdd-contact-item">
                        <User size={16} className="pdd-contact-icon" />
                        <span>{person.user_first_name} {person.user_last_name} {person.user_other_names ? `(${person.user_other_names})` : ''}</span>
                      </div>
                      <div className="pdd-contact-item">
                        <Mail size={16} className="pdd-contact-icon" />
                        <span>{person.user_email || person.email}</span>
                      </div>
                      <div className="pdd-contact-item">
                        <Fingerprint size={16} className="pdd-contact-icon" />
                        <span>Handle: @{person.user_username}</span>
                      </div>
                      <div className="pdd-contact-item">
                        <Phone size={16} className="pdd-contact-icon" />
                        <span>{role === 'STUDENT' ? (formData.guardian_phone || 'No phone') : (formData.phone_number || 'No phone')}</span>
                      </div>
                      {role === 'STUDENT' && (
                        <div className="pdd-contact-item">
                          <Mail size={16} className="pdd-contact-icon" />
                          <span>{formData.guardian_email || 'No guardian email'}</span>
                          {formData.is_guardian_email_verified && (
                            <span style={{ color: '#16a34a', fontWeight: 600 }}> ✓</span>
                          )}
                        </div>
                      )}
                      <div className="pdd-contact-item">
                        <ShieldCheck size={16} className="pdd-contact-icon" />
                        <span>{formData.user_is_approved ? 'Verified Access' : 'Awaiting Approval'}</span>
                      </div>
                      {role === 'STAFF' && (
                      <div className="pdd-contact-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <KeyRound size={16} className="pdd-contact-icon" style={{ flexShrink: 0 }} />
                          {assignedRoles.length > 0 ? (
                            assignedRoles.map((roleOption) => (
                              <span 
                                key={roleOption.id} 
                                className={`pdd-role-tag-assignment ${roleOption.is_assignable === false ? 'pdd-role-tag-locked' : ''}`}
                                title={roleOption.is_assignable === false ? roleOption.out_of_plan_reason : ''}
                              >
                                <span>{roleOption.name}</span>
                                {roleOption.is_assignable === false && (
                                  <Lock size={11} style={{ color: '#f59e0b', marginLeft: '4px' }} />
                                )}
                                {isSuperOrAdmin && (
                                  <button
                                    type="button"
                                    className="pdd-role-remove-btn"
                                    onClick={() => handleRemoveRole(roleOption.id, roleOption.name)}
                                    title={`Remove role: ${roleOption.name}`}
                                    disabled={savingAssignment}
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                )}
                              </span>
                            ))
                          ) : (
                            <span>No custom roles assigned</span>
                          )}
                        </div>
                        {assignedRoles.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPermissionsModal(true)}
                            style={{
                              marginLeft: '24px',
                              fontSize: '11px',
                              color: '#00d2ff',
                              background: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              padding: '2px 0',
                              textAlign: 'left'
                            }}
                          >
                            View Role Permissions
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  )}
                </div>

                {/* Academic / Professional Details */}
                <div className="pdd-section">
                  <h3 className="pdd-section-label">
                    {role === 'STUDENT' ? 'Academic Placement' : 'Professional Record'}
                  </h3>
                  <div className="pdd-info-list">
                    <div className="pdd-info-row">
                      <span className="pdd-info-label">Department</span>
                      {isEditing ? (
                        <select
                          className="pdd-input pdd-input--right"
                          value={formData.department || ''}
                          onChange={e => setFormData({ ...formData, department: e.target.value })}
                        >
                          <option value="">Unassigned</option>
                          {academics.departments?.map(dept => (
                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="pdd-info-value">{person.department_name || 'Unassigned'}</span>
                      )}
                    </div>
                    {role === 'STUDENT' ? (
                      <>
                        <div className="pdd-info-row">
                          <span className="pdd-info-label">Current Form</span>
                          {isEditing ? (
                            <select
                              className="pdd-input pdd-input--right"
                              value={formData.form || ''}
                              onChange={e => setFormData({ ...formData, form: e.target.value ? Number(e.target.value) : null })}
                            >
                              <option value="">Unassigned</option>
                              {academics.forms?.map(f => (
                                <option key={f.id} value={f.id}>{f.name}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="pdd-info-value">{person.form_name || 'N/A'}</span>
                          )}
                        </div>
                        <div className="pdd-info-row">
                          <span className="pdd-info-label">Alma Mater</span>
                          {isEditing ? (
                            <input
                              className="pdd-input pdd-input--right"
                              value={formData.previous_school || ''}
                              onChange={e => setFormData({ ...formData, previous_school: e.target.value })}
                              placeholder="Previous School"
                            />
                          ) : (
                            <span className="pdd-info-value">{formData.previous_school || 'N/A'}</span>
                          )}
                        </div>
                        <div className="pdd-info-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.5rem', borderBottom: 'none' }}>
                          <span className="pdd-info-label u-text-purple-300 u-font-bold">🎯 Elective Subjects Track</span>
                          {isEditing ? (
                            <div className="elective-track-container">
                              {academics.subjects
                                .filter(s => !s.is_core && (!s.forms || s.forms.length === 0 || s.forms.some(f => (f.id || f) == (formData.form || person.form))))
                                .map(s => {
                                  const isChecked = (formData.elective_subjects || []).includes(s.id);
                                  return (
                                    <button
                                      key={s.id}
                                      type="button"
                                      onClick={() => {
                                        const current = formData.elective_subjects || [];
                                        const next = isChecked ? current.filter(id => id !== s.id) : [...current, s.id];
                                        setFormData({ ...formData, elective_subjects: next });
                                      }}
                                      className={`elective-track-pill ${isChecked ? 'checked' : ''}`}
                                    >
                                      <span className="check-icon">{isChecked ? '✓' : '+'}</span>
                                      <span>{s.name} {s.code ? `(${s.code})` : ''}</span>
                                    </button>
                                  );
                                })}
                              {academics.subjects.filter(s => !s.is_core && (!s.forms || s.forms.length === 0 || s.forms.some(f => (f.id || f) == (formData.form || person.form)))).length === 0 && (
                                <span style={{ fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>No elective subjects available for this form placement.</span>
                              )}
                            </div>
                          ) : (
                            <div className="u-flex-row u-flex-wrap u-gap-1.5 u-mt-1">
                              {(person.elective_subject_ids || person.elective_subjects || []).length > 0 ? (
                                (person.elective_subject_ids || person.elective_subjects || []).map(subId => {
                                  const subObj = academics.subjects?.find(s => s.id === subId);
                                  return (
                                    <span key={subId} className="academics-tag-pill elective">
                                      {subObj ? `${subObj.name} (${subObj.code || ''})` : `Subject ID: ${subId}`}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className="u-text-xs u-text-muted u-italic">No elective subjects assigned</span>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="pdd-info-row">
                          <span className="pdd-info-label">Staff Category</span>
                          {isEditing ? (
                            <select
                              className="pdd-input pdd-input--right"
                              value={formData.staff_category || 'TEACHING'}
                              onChange={e => setFormData({ ...formData, staff_category: e.target.value })}
                            >
                              <option value="TEACHING">Teaching Staff</option>
                              <option value="NON_TEACHING">Non-Teaching Staff</option>
                            </select>
                          ) : (
                            <span className="pdd-info-value">{formData.staff_category === 'NON_TEACHING' ? 'Non-Teaching Staff' : 'Teaching Staff'}</span>
                          )}
                        </div>
                        <div className="pdd-info-row">
                          <span className="pdd-info-label">Qualification</span>
                          {isEditing ? (
                            <select
                              className="pdd-input pdd-input--right"
                              value={formData.qualification}
                              onChange={e => setFormData({ ...formData, qualification: e.target.value })}
                            >
                              <option value="CERTIFICATE">Certificate</option>
                              <option value="DIPLOMA">Diploma</option>
                              <option value="HND">HND</option>
                              <option value="DEGREE">Bachelor Degree</option>
                              <option value="MASTERS">Masters Degree</option>
                              <option value="PHD">PhD</option>
                              <option value="OTHER">Other</option>
                            </select>
                          ) : (
                            <span className="pdd-info-value">{formData.qualification || 'Not Specified'}</span>
                          )}
                        </div>
                        <div className="pdd-info-row">
                          <span className="pdd-info-label">Specialization</span>
                          {isEditing ? (
                            <select
                              className="pdd-input pdd-input--right"
                              value={formData.specialization}
                              onChange={e => setFormData({ ...formData, specialization: e.target.value })}
                              disabled={formData.staff_category === 'NON_TEACHING'}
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
                            <span className="pdd-info-value">{formData.staff_category === 'NON_TEACHING' ? 'N/A' : (formData.specialization || 'General')}</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* STAFF ONLY – Teaching Load (TEACHING category only) */}
                {role === 'STAFF' && (formData.staff_category || person.staff_category) !== 'NON_TEACHING' && (
                  <div className="pdd-section pdd-career-load slide-in-bottom">
                    <h3 className="pdd-section-label pdd-section-label--row">
                      <span>Current Teaching Load</span>
                      <span className="pdd-term-badge">{academics.term?.term.replace('_', ' ')}</span>
                    </h3>

                    <div className="pdd-load-grid">
                      {activeSubjects.length > 0 || activeForms.length > 0 ? (
                        <>
                          {activeSubjects.map(s => (
                            <div key={`s-${s.id}`} className="pdd-load-item pdd-load-item--hoverable">
                              <BookOpen size={12} className="pdd-contact-icon" />
                              <span>
                                {s.subject_name}
                                {(s.term_name || s.academic_year) ? ` — ${s.term_name || ''}${s.term_name && s.academic_year ? ' ' : ''}${s.academic_year ? `(${s.academic_year})` : ''}` : ''}
                              </span>
                              {canEditTargetPerson && (
                                <button
                                  onClick={() => handleRemoveAssignment('subject', s.id)}
                                  className="pdd-load-remove-btn"
                                  title="Remove assignment"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          ))}
                          {activeForms.map(f => (
                            <div key={`f-${f.id}`} className="pdd-load-item pdd-load-item--hoverable">
                              <UserCheck size={12} className="pdd-contact-icon" />
                              <span>
                                Form Master: {f.form_name}
                                {(f.term_name || f.academic_year) ? ` — ${f.term_name || ''}${f.term_name && f.academic_year ? ' ' : ''}${f.academic_year ? `(${f.academic_year})` : ''}` : ''}
                              </span>
                              {canEditTargetPerson && (
                                <button
                                  onClick={() => handleRemoveAssignment('form', f.id)}
                                  className="pdd-load-remove-btn"
                                  title="Remove assignment"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          ))}
                        </>
                      ) : (
                        <p className="pdd-muted-text pdd-muted-text--italic">No active teaching load assigned for this term.</p>
                      )}

                      {archivedCount > 0 && (
                        <div style={{ marginTop: '0.75rem' }}>
                          <button
                            type="button"
                            className="pdd-ft-btn"
                            onClick={() => setShowArchivedAssignments(prev => !prev)}
                            style={{ width: '100%', justifyContent: 'space-between' }}
                          >
                            <span>{showArchivedAssignments ? 'Hide' : 'Show'} Archived Assignments ({archivedCount})</span>
                            <span>{showArchivedAssignments ? '▾' : '▸'}</span>
                          </button>

                          {showArchivedAssignments && (
                            <div className="pdd-load-grid" style={{ marginTop: '0.5rem' }}>
                              {archivedSubjects.map(s => (
                                <div key={`as-${s.id}`} className="pdd-load-item">
                                  <BookOpen size={12} className="pdd-contact-icon" />
                                  <span>
                                    {s.subject_name}
                                    {(s.term_name || s.academic_year) ? ` — ${s.term_name || ''}${s.term_name && s.academic_year ? ' ' : ''}${s.academic_year ? `(${s.academic_year})` : ''}` : ''}
                                  </span>
                                </div>
                              ))}
                              {archivedForms.map(f => (
                                <div key={`af-${f.id}`} className="pdd-load-item">
                                  <UserCheck size={12} className="pdd-contact-icon" />
                                  <span>
                                    Form Master: {f.form_name}
                                    {(f.term_name || f.academic_year) ? ` — ${f.term_name || ''}${f.term_name && f.academic_year ? ' ' : ''}${f.academic_year ? `(${f.academic_year})` : ''}` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* NON-TEACHING ONLY – Operational Role Summary Card */}
                {role === 'STAFF' && (formData.staff_category || person.staff_category) === 'NON_TEACHING' && (
                  <div className="pdd-section pdd-operational-role slide-in-bottom">
                    <h3 className="pdd-section-label">Operational Role & Division</h3>
                    <div className="pdd-info-list">
                      <div className="pdd-info-row">
                        <span className="pdd-info-label">Workspace Category</span>
                        <span className="pdd-info-value">
                          <span className="pdd-nt-category-badge">Administrative &amp; Operational</span>
                        </span>
                      </div>
                      <div className="pdd-info-row">
                        <span className="pdd-info-label">Designation</span>
                        <span className="pdd-info-value">{formData.designation_display || formData.designation || 'General Staff'}</span>
                      </div>
                      <div className="pdd-info-row">
                        <span className="pdd-info-label">Division / Department</span>
                        <span className="pdd-info-value">{person.department_name || 'Unassigned'}</span>
                      </div>
                      <div className="pdd-info-row">
                        <span className="pdd-info-label">Employment Status</span>
                        <span className={`pdd-info-value pdd-employment-status pdd-employment-status--${(formData.status || 'ACTIVE').toLowerCase()}`}>
                          {formData.status === 'ACTIVE' ? 'Active Duty'
                            : formData.status === 'ON_LEAVE' ? 'On Leave'
                            : formData.status === 'SABBATICAL' ? 'Sabbatical'
                            : formData.status === 'RESIGNED' ? 'Resigned / Terminated'
                            : formData.status || 'Active Duty'}
                        </span>
                      </div>
                      <div className="pdd-info-row">
                        <span className="pdd-info-label">Qualification</span>
                        <span className="pdd-info-value">{formData.qualification || 'Not Specified'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* STAFF ONLY – Role Assignment (ALL staff categories) */}
                {role === 'STAFF' && canEditTargetPerson && (
                  <div className="pdd-section pdd-role-assignment-section slide-in-bottom">
                    <h3 className="pdd-section-label">Role Assignment</h3>
                    <div className="pdd-role-assignment-row">
                      <select
                        value={selectedRoleId || ''}
                        onChange={(e) => setSelectedRoleId(e.target.value ? Number(e.target.value) : null)}
                        disabled={loadingRoles || savingAssignment}
                        className="pdd-input"
                      >
                        <option value="">Select Role to Assign</option>
                        {availableRoles.map((r) => (
                          <option 
                            key={r.id} 
                            value={r.id}
                            disabled={r.is_assignable === false}
                          >
                            {r.name}{r.is_assignable === false ? ' (Locked - Plan Upgrade Required)' : ''}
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
                  </div>
                )}

                {/* STAFF ONLY – Assignment Controls (TEACHING category only) */}
                {role === 'STAFF' && canEditTargetPerson && (formData.staff_category || person.staff_category) !== 'NON_TEACHING' && (
                  <div className="pdd-section pdd-assignment-controls slide-in-bottom">
                    <div className="pdd-section-header-row">
                      <h3 className="pdd-section-label">Quick Assignments</h3>
                      <span className="pdd-term-badge">{academics.term?.term.replace('_', ' ')}</span>
                    </div>

                    {/* Assignment Toggle Buttons */}
                    <div className="pdd-ft-actions">
                      <button
                        className={`pdd-ft-btn${assignmentState.type === 'subject' ? ' pdd-ft-btn--active' : ''}`}
                        onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'subject' ? null : 'subject', feedback: null }))}
                      >
                        <BookOpen size={16} />
                        Assign Subject
                      </button>
                      <button
                        className={`pdd-ft-btn${assignmentState.type === 'form' ? ' pdd-ft-btn--active' : ''}`}
                        onClick={() => setAssignmentState(prev => ({ ...prev, type: prev.type === 'form' ? null : 'form', feedback: null }))}
                      >
                        <UserCheck size={16} />
                        Appoint Form Tutor
                      </button>
                    </div>

                    {/* Subject Assignment Form */}
                    {assignmentState.type === 'subject' && (() => {
                      const availableSubjects = academics.subjects.filter(s => s.department === person.department);
                      const availableForms = academics.forms.filter(f => f.department === person.department);
                      return (
                        <div className="pdd-ft-form slide-in-bottom">
                          <select
                            className="pdd-input"
                            value={assignmentState.targetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, targetId: e.target.value }))}
                            disabled={academicsLoading || availableSubjects.length === 0}
                          >
                            <option value="">
                              {academicsLoading ? 'Loading subjects...' : availableSubjects.length === 0 ? 'No subjects found' : 'Select Subject'}
                            </option>
                            {availableSubjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                          <select
                            className="pdd-input"
                            value={assignmentState.subTargetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, subTargetId: e.target.value }))}
                            disabled={academicsLoading || availableForms.length === 0}
                          >
                            <option value="">
                              {academicsLoading ? 'Loading classes...' : availableForms.length === 0 ? 'No classes found' : 'Select Form / Class'}
                            </option>
                            {availableForms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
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
                      );
                    })()}

                    {/* Form Tutor Assignment Form */}
                    {assignmentState.type === 'form' && (() => {
                      const availableForms = academics.forms.filter(f => f.department === person.department);
                      return (
                        <div className="pdd-ft-form slide-in-bottom">
                          <p className="pdd-muted-text">
                            Assign {person.user_first_name} as the primary Form Tutor for selected class.
                          </p>
                          <select
                            className="pdd-input"
                            value={assignmentState.targetId}
                            onChange={(e) => setAssignmentState(prev => ({ ...prev, targetId: e.target.value }))}
                            disabled={academicsLoading || availableForms.length === 0}
                          >
                            <option value="">
                              {academicsLoading ? 'Loading classes...' : availableForms.length === 0 ? 'No classes found' : 'Select Class'}
                            </option>
                            {availableForms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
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
                      );
                    })()}

                    {/* Feedback Message */}
                    {assignmentState.feedback && (
                      <div className={`pdd-ft-feedback pdd-ft-feedback--${assignmentState.feedback.type}`}>
                        {assignmentState.feedback.type === 'success'
                          ? <ShieldCheck size={12} />
                          : <AlertCircle size={12} />}
                        <span>{assignmentState.feedback.message}</span>
                        {assignmentState.feedback.action && (
                          <button className="pdd-alert-action-btn" onClick={assignmentState.feedback.action}>
                            Go to Curriculum
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* ════════ SECURITY VIEW ════════ */}
            {view === 'security' && (
              <div className="pdd-security-view slide-in-bottom">

                {/* Account Identity Banner */}
                <div className="pdd-security-identity">
                  <div className="pdd-security-identity-icon">
                    <ShieldCheck size={20} />
                  </div>
                  <div className="pdd-security-identity-info">
                    <p className="pdd-security-identity-name">
                      {person.user_first_name} {person.user_last_name}
                    </p>
                    <p className="pdd-security-identity-handle">@{person.user_username}</p>
                  </div>
                  <span className={`pdd-security-badge${formData.is_active ? ' pdd-security-badge--active' : ' pdd-security-badge--inactive'}`}>
                    {formData.is_active ? 'Active' : 'Locked Out'}
                  </span>
                </div>

                {/* Account Status Control */}
                <div className="pdd-section">
                  <h3 className="pdd-section-label">Account Access Control</h3>

                  <div className="pdd-security-control-card">
                    <div className="pdd-security-control-info">
                      <ShieldBan size={18} className="pdd-security-control-icon" />
                      <div>
                        <p className="pdd-security-control-title">
                          {formData.is_active ? 'Account Active' : 'Account Suspended'}
                        </p>
                        <p className="pdd-security-control-desc">
                          {formData.is_active
                            ? 'This user can log in and access the portal.'
                            : 'This user is blocked from logging in.'}
                        </p>
                      </div>
                    </div>
                    <button
                      className={`pdd-toggle-access-btn${formData.is_active ? ' pdd-toggle-access-btn--deactivate' : ' pdd-toggle-access-btn--activate'}`}
                      onClick={handleToggleStatus}
                    >
                      {formData.is_active ? 'Suspend Access' : 'Restore Access'}
                    </button>
                  </div>
                </div>

                {/* Password Reset */}
                <div className="pdd-section">
                  <h3 className="pdd-section-label">
                    <KeyRound size={14} style={{ marginRight: '0.5rem', opacity: 0.7 }} />
                    Reset Password
                  </h3>

                  <div className="pdd-security-separator" />

                  <div className="pdd-auth-form">
                    {/* New Password */}
                    <div className="pdd-field">
                      <label className="pdd-field-label">New Password</label>
                      <div className="pdd-password-input-wrapper">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className="pdd-input pdd-input--password"
                          value={authFormData.password}
                          onChange={e => setAuthFormData(prev => ({ ...prev, password: e.target.value }))}
                          placeholder="Enter new password"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          className="pdd-password-toggle"
                          onClick={() => setShowPassword(v => !v)}
                          aria-label="Toggle password visibility"
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm Password */}
                    <div className="pdd-field">
                      <label className="pdd-field-label">Confirm Password</label>
                      <div className="pdd-password-input-wrapper">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          className="pdd-input pdd-input--password"
                          value={authFormData.confirmPassword}
                          onChange={e => setAuthFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                          placeholder="Repeat new password"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          className="pdd-password-toggle"
                          onClick={() => setShowConfirmPassword(v => !v)}
                          aria-label="Toggle confirm password visibility"
                        >
                          {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    {/* Password strength hint */}
                    {authFormData.password && (
                      <div className="pdd-password-match-hint">
                        {authFormData.password === authFormData.confirmPassword && authFormData.confirmPassword
                          ? <><ShieldCheck size={12} /> Passwords match</>
                          : authFormData.confirmPassword
                            ? <><ShieldAlert size={12} /> Passwords do not match</>
                            : null}
                      </div>
                    )}

                    {/* Auth Feedback */}
                    {authFeedback && (
                      <div className={`pdd-auth-feedback pdd-auth-feedback--${authFeedback.type}`}>
                        {authFeedback.type === 'success'
                          ? <ShieldCheck size={14} />
                          : <AlertCircle size={14} />}
                        <span>{authFeedback.message}</span>
                      </div>
                    )}

                    <PremiumButton
                      variant="primary"
                      size="sm"
                      fullWidth
                      onClick={handleUpdateAuth}
                      loading={loading}
                      disabled={!authFormData.password || !authFormData.confirmPassword}
                    >
                      <KeyRound size={14} style={{ marginRight: '0.5rem' }} />
                      Update Password
                    </PremiumButton>
                  </div>
                </div>

                {/* Approval Status */}
                <div className="pdd-section">
                  <h3 className="pdd-section-label">Approval Status</h3>
                  <div className="pdd-security-control-card">
                    <div className="pdd-security-control-info">
                      <ShieldCheck size={18} className="pdd-security-control-icon" />
                      <div>
                        <p className="pdd-security-control-title">
                          {formData.user_is_approved ? 'Account Approved' : 'Pending Approval'}
                        </p>
                        <p className="pdd-security-control-desc">
                          {formData.user_is_approved
                            ? 'This account has been verified by an administrator.'
                            : 'This account is awaiting administrator verification.'}
                        </p>
                      </div>
                    </div>
                    <button
                      className={`pdd-toggle-access-btn${formData.user_is_approved ? ' pdd-toggle-access-btn--deactivate' : ' pdd-toggle-access-btn--activate'}`}
                      onClick={async () => {
                        const newVal = !formData.user_is_approved;
                        setFormData(prev => ({ ...prev, user_is_approved: newVal }));
                        try {
                          const userId = getUserLookupId();
                          if (userId) await updateUserAuth(userId, { is_approved: newVal });
                          if (onUpdateSuccess) onUpdateSuccess();
                        } catch (e) {
                          setFormData(prev => ({ ...prev, user_is_approved: !newVal }));
                          notify('Failed to update approval status.', 'error');
                        }
                      }}
                    >
                      {formData.user_is_approved ? 'Revoke Approval' : 'Approve Account'}
                    </button>
                  </div>
                </div>

              </div>
            )}

            {/* ════════ FINANCE VIEW ════════ */}
            {view === 'finance' && role === 'STUDENT' && (
              <div className="pdd-finance-view slide-in-bottom">
                <div className="pdd-section">
                  <h3 className="pdd-section-label">
                    <CreditCard size={14} style={{ marginRight: '0.5rem', opacity: 0.7 }} />
                    Financial Ledger
                  </h3>

                  {ledgerLoading ? (
                    <div className="pdd-loading-state">
                      <Loader2 size={20} className="pdd-spin" />
                      <span>Loading financial records…</span>
                    </div>
                  ) : ledger ? (
                    <div className="pdd-ledger-card">
                      <div className="pdd-ledger-stat">
                        <span className="pdd-ledger-stat-label">Total Fees</span>
                        <span className="pdd-ledger-stat-value">{ledger.currency === 'GHS' ? 'GH₵' : (ledger.currency || 'GH₵')} {Number(ledger.total_fees || 0).toLocaleString()}</span>
                      </div>
                      <div className="pdd-ledger-stat">
                        <span className="pdd-ledger-stat-label">Total Paid</span>
                        <span className="pdd-ledger-stat-value pdd-ledger-stat-value--paid">{ledger.currency === 'GHS' ? 'GH₵' : (ledger.currency || 'GH₵')} {Number(ledger.total_paid || 0).toLocaleString()}</span>
                      </div>
                      <div className="pdd-ledger-stat">
                        <span className="pdd-ledger-stat-label">Balance Due</span>
                        <span className={`pdd-ledger-stat-value${Number(ledger.balance || 0) > 0 ? ' pdd-ledger-stat-value--owed' : ' pdd-ledger-stat-value--clear'}`}>
                          {ledger.currency === 'GHS' ? 'GH₵' : (ledger.currency || 'GH₵')} {Number(ledger.balance || 0).toLocaleString()}
                        </span>
                      </div>
                      {Number(ledger.balance || 0) > 0 && (
                        <>
                          <div className="pdd-ledger-notice">
                            <AlertCircle size={14} />
                            <span>Outstanding balance must be cleared to access term results.</span>
                          </div>
                          {!showPaymentForm && (
                            <PremiumButton 
                              variant="primary" 
                              style={{ width: '100%', marginTop: '1rem', justifyContent: 'center' }}
                              onClick={() => setShowPaymentForm(true)}
                            >
                              <CreditCard size={16} style={{ marginRight: '0.5rem' }} />
                              Record Payment
                            </PremiumButton>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="pdd-empty-state">
                      <CreditCard size={32} style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
                      <p>No ledger record found for this student.</p>
                    </div>
                  )}

                  {showPaymentForm && (
                    <div className="pdd-section" style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '0.5rem', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: '600', color: '#fff', marginBottom: '1rem' }}>Record Payment</h4>
                      
                      {paymentError && paymentError.toLowerCase().includes('cashier session') ? (
                        <div style={{ padding: '1rem', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '0.375rem', marginBottom: '1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                            <ShieldAlert size={18} style={{ color: '#fbbf24', marginTop: '0.1rem' }} />
                            <div style={{ flex: 1 }}>
                              <h5 style={{ color: '#fbbf24', fontSize: '0.85rem', fontWeight: 600, margin: '0 0 0.25rem 0' }}>Cashier Session Required</h5>
                              <p style={{ color: '#cbd5e1', fontSize: '0.8rem', margin: '0 0 0.75rem 0', lineHeight: 1.4 }}>
                                You cannot record a payment without an active cashier session. Start your shift directly below.
                              </p>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <div style={{ position: 'relative', width: '120px' }}>
                                  <span style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.8rem' }}>GH₵</span>
                                  <input 
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="premium-input-sm"
                                    style={{ width: '100%', paddingLeft: '2.2rem' }}
                                    value={inlineFloat}
                                    onChange={e => setInlineFloat(e.target.value)}
                                    placeholder="Float"
                                    disabled={inlineSessionLoading}
                                  />
                                </div>
                                <PremiumButton 
                                  variant="primary" 
                                  size="sm" 
                                  loading={inlineSessionLoading}
                                  onClick={async () => {
                                    setInlineSessionLoading(true);
                                    const res = await openSession(inlineFloat || 0);
                                    setInlineSessionLoading(false);
                                    if (res.success) {
                                      setPaymentError(null);
                                      notify('Cashier session started successfully.', 'success');
                                    } else {
                                      notify(res.error || 'Failed to start session.', 'error');
                                    }
                                  }}
                                >
                                  Start Shift
                                </PremiumButton>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : paymentError && (
                        <div style={{ padding: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.375rem', marginBottom: '1rem', fontSize: '0.8rem' }}>
                          {paymentError}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Amount ({ledger?.currency === 'GHS' ? 'GH₵' : (ledger?.currency || 'GH₵')}) <span style={{color: '#ef4444'}}>*</span></label>
                          <input 
                            type="number" 
                            step="0.01" 
                            min="0"
                            className="premium-input-sm" 
                            style={{ width: '100%' }}
                            value={paymentAmount}
                            onChange={(e) => setPaymentAmount(e.target.value)}
                            placeholder="Enter amount to pay"
                          />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Payment Method <span style={{color: '#ef4444'}}>*</span></label>
                            <select 
                              className="premium-input-sm" 
                              style={{ width: '100%' }}
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                            >
                              <option value="CASH">Cash</option>
                              <option value="BANK_TRANSFER">Bank Deposit</option>
                              <option value="MOBILE_MONEY">Mobile Money</option>
                              <option value="ONLINE">Online Gateway</option>
                              <option value="CHEQUE">Cheque</option>
                            </select>
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Reference (Optional)</label>
                            <input 
                              type="text" 
                              className="premium-input-sm" 
                              style={{ width: '100%' }}
                              value={paymentReference}
                              onChange={(e) => setPaymentReference(e.target.value)}
                              placeholder="Cheque No. / Momo ID"
                            />
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                          <PremiumButton 
                            variant="secondary" 
                            size="sm" 
                            onClick={() => {
                              setShowPaymentForm(false);
                              setPaymentAmount('');
                              setPaymentError(null);
                            }}
                            disabled={paymentSubmitting}
                          >
                            Cancel
                          </PremiumButton>
                          <PremiumButton 
                            variant="primary" 
                            size="sm" 
                            onClick={async () => {
                              const amt = parseFloat(paymentAmount);
                              if (isNaN(amt) || amt <= 0) {
                                setPaymentError("Please enter a valid amount greater than 0.");
                                return;
                              }
                              setPaymentSubmitting(true);
                              setPaymentError(null);
                              try {
                                // 1. Fetch pending charges for auto-allocation
                                const studentUuid = person.student_uuid || person.uuid;
                                if (!studentUuid) {
                                  throw new Error('Student identifier is unavailable. Please close and reopen the student record.');
                                }
                                const chargesRes = await apiGet(`/finance/student-charges/?student_uuid=${studentUuid}`);
                                let pendingCharges = (chargesRes.results || chargesRes || []).filter(c => c.status === 'PENDING' || c.status === 'PARTIALLY_PAID');
                                
                                // Sort oldest first (assuming ID order is chronological enough)
                                pendingCharges = pendingCharges.sort((a, b) => a.id - b.id);

                                let remainingAmt = amt;
                                const allocations = [];

                                for (const charge of pendingCharges) {
                                  if (remainingAmt <= 0) break;
                                  const due = parseFloat(charge.amount) - parseFloat(charge.paid_amount || 0) - parseFloat(charge.adjusted_amount || 0);
                                  if (due > 0) {
                                    const allocAmt = Math.min(due, remainingAmt);
                                    allocations.push({
                                      charge_id: charge.id,
                                      amount: allocAmt.toFixed(2)
                                    });
                                    remainingAmt -= allocAmt;
                                  }
                                }

                                if (allocations.length === 0) {
                                  throw new Error("No pending charges found to allocate payment to.");
                                }

                                const payload = {
                                  student_id: person.student_id || person.id,
                                  amount: amt.toFixed(2),
                                  payment_method: paymentMethod,
                                  payment_reference: paymentReference,
                                  notes: "Auto-allocated via drawer",
                                  allocations: allocations
                                };

                                const res = await fetch(`${API_BASE_URL}/finance/record-payment/`, {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    'Authorization': `Bearer ${accessToken}`
                                  },
                                  body: JSON.stringify(payload)
                                });
                                
                                const data = await res.json();
                                if (!res.ok) throw new Error(data.error || data.detail || "Failed to record payment");

                                notify('Payment recorded successfully', 'success');
                                setShowPaymentForm(false);
                                setPaymentAmount('');
                                setPaymentReference('');
                                fetchLedger(); // Refresh ledger balances
                                if (onUpdateSuccess) onUpdateSuccess();
                              } catch (err) {
                                console.error('Payment Error:', err);
                                setPaymentError(err.message || 'An unexpected error occurred while processing payment.');
                              } finally {
                                setPaymentSubmitting(false);
                              }
                            }}
                            loading={paymentSubmitting}
                          >
                            Submit Payment
                          </PremiumButton>
                        </div>
                      </div>
                    </div>
                  )}

                  <PremiumButton 
                    variant="secondary" 
                    style={{ width: '100%', marginTop: '1rem', justifyContent: 'center' }}
                    onClick={() => navigate(PATHS.ADMIN.FINANCE_STUDENT_LEDGER(encodeURIComponent(person.admission_number || '')))}
                  >
                    <History size={16} style={{ marginRight: '0.5rem' }} />
                    View Full Ledger
                  </PremiumButton>
                </div>
              </div>
            )}

          </div>

          {/* ── Footer ── */}
          <div className="pdd-footer">
            {view === 'info' && canEditTargetPerson && (
              isEditing ? (
                <>
                  <PremiumButton variant="secondary" size="sm" onClick={() => setIsEditing(false)} disabled={loading}>
                    <RotateCcw size={14} style={{ marginRight: '0.5rem' }} /> Cancel
                  </PremiumButton>
                  <PremiumButton variant="primary" size="sm" onClick={handleSave} loading={loading}>
                    <Save size={14} style={{ marginRight: '0.5rem' }} /> Save Changes
                  </PremiumButton>
                </>
              ) : (
                <PremiumButton variant="secondary" size="sm" className="pdd-footer-edit-btn" onClick={() => setIsEditing(true)}>
                  <Briefcase size={14} style={{ marginRight: '0.5rem' }} /> Edit Profile
                </PremiumButton>
              )
            )}
          </div>

        </GlassCard>
      </div>
    </div>
  );

  return (
    <>
      {createPortal(drawerContent, document.body)}
      <PremiumModal
        isOpen={showPermissionsModal}
        onClose={() => setShowPermissionsModal(false)}
        title="Role Permissions Overview"
        size="medium"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxHeight: '60vh', overflowY: 'auto', paddingRight: '0.5rem' }}>
          {availableRoles
            .filter((r) => selectedRoleIds.includes(r.id))
            .map((role) => (
              <div key={role.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '1.25rem' }}>
                <h4 style={{ color: '#00d2ff', fontSize: '16px', fontWeight: '600', marginBottom: '0.25rem' }}>{role.name}</h4>
                <p style={{ color: 'rgba(255, 255, 255, 0.6)', fontSize: '13px', marginBottom: '0.75rem' }}>{role.description || 'No description provided.'}</p>
                {role.permissions_detail && role.permissions_detail.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.5rem' }}>
                    {role.permissions_detail.map((perm) => (
                      <div 
                        key={perm.id} 
                        style={{ 
                          background: 'rgba(255, 255, 255, 0.03)', 
                          padding: '0.5rem 0.75rem', 
                          borderRadius: '4px', 
                          border: '1px solid rgba(255, 255, 255, 0.05)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '12px'
                        }}
                      >
                        <span style={{ color: 'rgba(255, 255, 255, 0.9)', fontWeight: '500' }}>{perm.name}</span>
                        <span style={{ color: 'rgba(255, 255, 255, 0.4)', fontFamily: 'monospace', fontSize: '11px' }}>
                          {perm.content_type}.{perm.codename}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'rgba(255, 255, 255, 0.35)', fontSize: '12px', fontStyle: 'italic' }}>No permissions assigned to this role.</p>
                )}
              </div>
            ))}
        </div>
      </PremiumModal>
    </>
  );
}
