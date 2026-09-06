import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, ArrowRight, ArrowLeft, Copy, CheckCircle, FileText, Upload, AlertTriangle, GraduationCap, Briefcase } from 'lucide-react';
import PremiumButton from '../Common/PremiumButton';
import PremiumModal from '../Common/PremiumModal';
import { registerStudentProfile, registerTeacherProfile, validateStudentCredentials } from '../../api/admin/people';
import { 
  registerStudentProfile as vpRegisterStudentProfile,
  registerTeacherProfile as vpRegisterTeacherProfile,
  validateStudentCredentials as vpValidateStudentCredentials
} from '../../api/staff/vpAdmissions';
import { getDepartments, getForms, getSubjects } from '../../api/admin/academics';
import useTenantStore from '../../store/tenantStore';
import { useAuthStore } from '../../store/authStore';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './RegistrationModal.css';

export default function RegistrationModal({ isOpen, onClose, onSuccess, isVP = false, initialRole = 'STUDENT' }) {
  const { schoolId, schoolName } = useTenantStore();
  const { notify } = usePremiumNotification();
  const errorRef = useRef(null);
  
  const initialFormData = {
    first_name: '',
    last_name: '',
    other_names: '',
    email: '',
    username: '',
    password: '',
    gender: 'MALE',
    date_of_birth: '',
    enrollment_type: 'DAY',
    department_id: '',
    form_id: '',
    elective_subjects: [],
    guardian_title: 'Mr.',
    guardian_name: '',
    guardian_relationship: 'FATHER',
    guardian_phone: '',
    residential_address: '',
    previous_school: '',
    birth_certificate: null,
    report_card: null,
    bece_result: null,
    qualification: 'DEGREE',
    specialization: 'GENERAL',
    staff_category: 'TEACHING',
    // Staff employment details
    nationality: 'GHANAIAN',
    national_id: '',
    marital_status: 'SINGLE',
    designation: 'SUBJECT_TEACHER',
    employment_type: 'FULL_TIME',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    send_credentials_email: true,

    school_id: ''
  };

  const [step, setStep] = useState(1);
  const [role, setRole] = useState('STUDENT');
  const [formData, setFormData] = useState(initialFormData);
  const isTeachingStaff = role === 'STAFF' && formData.staff_category === 'TEACHING';
  const isNonTeachingStaff = role === 'STAFF' && formData.staff_category === 'NON_TEACHING';
  
  const [generatedCreds, setGeneratedCreds] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  
  const [lookups, setLookups] = useState({ depts: [], forms: [], subjects: [], schools: [] });
  const [loading, setLoading] = useState(false);
  const [credentialStatus, setCredentialStatus] = useState('idling'); // idling, generating, validated, error
  const [isUsernameTaken, setIsUsernameTaken] = useState(false);
  const [isEmailTaken, setIsEmailTaken] = useState(false);
  const [error, setError] = useState('');
  const { user } = useAuthStore();
  const permissions = user?.permissions || [];
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const hasPerm = (key) => isSuperOrAdmin || permissions.includes(key);

  const canRegisterStudent = hasPerm('students.manage_admissions_records') || hasPerm('students.manage_student_records') || hasPerm('accounts.manage_admissions');
  const canRegisterStaff = hasPerm('staff.manage_staff') || hasPerm('staff.manage_staff_records');
  const hasAnyRegistrationPerm = canRegisterStudent || canRegisterStaff;

  const isStaffSummary = generatedCreds?.role === 'STAFF';
  const staffEmailSent = isStaffSummary && generatedCreds?.emailStatus === 'sent' && generatedCreds?.emailSent;
  const staffEmailFailed = isStaffSummary && generatedCreds?.emailStatus === 'failed';
  const staffEmailSkipped = isStaffSummary && generatedCreds?.emailStatus === 'skipped';

  useEffect(() => {
    if (isOpen) {
      // Refresh form to initial state on every open
      setFormData(initialFormData);
      setGeneratedCreds(null);
      setCopyFeedback(false);
      setCredentialStatus('idling');
      setIsUsernameTaken(false);
      setIsEmailTaken(false);
      setError('');
      setStep(1);

      if (initialRole === 'STAFF' && canRegisterStaff) {
        setRole('STAFF');
      } else if (canRegisterStudent) {
        setRole('STUDENT');
      } else if (canRegisterStaff) {
        setRole('STAFF');
      } else {
        setRole(null);
      }

      const fetchLookups = async () => {
        try {
          const fetchTasks = [getDepartments(), getForms(), getSubjects()];
          
          // Genesis Root: If no schoolId and superuser, fetch all schools
          if (!schoolId && user?.is_superuser) {
            const { apiGet } = await import('../../api/auth/client');
            fetchTasks.push(apiGet('/admin/accounts/schools/'));
          }

          const results = await Promise.all(fetchTasks);
          const [d, f, sub, s] = results;

          setLookups({ 
            depts: d?.results || d || [], 
            forms: f?.results || f || [],
            subjects: sub?.results || sub || [],
            schools: s?.results || s || []
          });

          // Auto-select school if only one exists and we are in root mode
          if (!schoolId && s?.results?.length === 1) {
            setFormData(prev => ({ ...prev, school_id: s.results[0].id }));
          }

        } catch (e) { console.error(e); }
      };
      fetchLookups();
    }
  }, [isOpen, canRegisterStudent, canRegisterStaff, initialRole]);

  const handleFileChange = (e, field) => {
    const file = e.target.files[0];
    if (!file) return;

    // 2MB validation
    if (file.size > 2 * 1024 * 1024) {
      setError(`File ${file.name} is too large. Maximum size is 2MB.`);
      e.target.value = '';
      return;
    }

    // Video check
    if (file.type.startsWith('video/')) {
      setError(`Videos are not allowed for ${field.replace('_', ' ')}.`);
      e.target.value = '';
      return;
    }

    setFormData(prev => ({ ...prev, [field]: file }));
    setError('');
  };

  const triggerCredentialValidation = async (customUsername = null) => {
    if (!formData.first_name || !formData.last_name) {
      setError("Please enter first and last names first.");
      return;
    }
    
    setCredentialStatus('generating');
    setError('');
    
    try {
      const apiValidate = isVP ? vpValidateStudentCredentials : validateStudentCredentials;
      const resp = await apiValidate({
        first_name: formData.first_name,
        last_name: formData.last_name,
        username: customUsername || formData.username,
        email: formData.email
      });
      
      setFormData(prev => {
        const updates = { username: resp.username };
        if (!prev.password || prev.password.includes('@')) {
          updates.password = resp.password;
        }
        return { ...prev, ...updates };
      });
      
      setIsUsernameTaken(resp.is_taken);
      setIsEmailTaken(resp.is_email_taken);
      setCredentialStatus('validated');
    } catch (e) {
      console.error("Validation failed", e);
      setCredentialStatus('error');
      setError("Credential generation failed. Please check your network and retry.");
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setGeneratedCreds(null);

    if (role === 'STUDENT' && !canRegisterStudent) {
      setError('You do not have security clearance to register student records.');
      setLoading(false);
      return;
    }
    if (role === 'STAFF' && !canRegisterStaff) {
      setError('You do not have security clearance to register staff records.');
      setLoading(false);
      return;
    }

    try {
      const form = new FormData();
      
      // Multi-tenant context
      const targetSchool = schoolId || formData.school_id;
      if (targetSchool) form.append('school', targetSchool);

      if (role === 'STUDENT') {
        // User fields (prefixed as expected by StudentProfileAdminSerializer)
        form.append('user_first_name', formData.first_name);
        form.append('user_last_name', formData.last_name);
        if (formData.other_names) form.append('user_other_names', formData.other_names);
        if (formData.email) form.append('user_email', formData.email);
        if (formData.username) form.append('user_username', formData.username);
        if (formData.password) form.append('user_password', formData.password);
        
        // Profile fields
        form.append('other_names', formData.other_names); // duplicate for profile syncing consistency
        form.append('gender', formData.gender);
        if (formData.date_of_birth) form.append('date_of_birth', formData.date_of_birth);
        if (formData.enrollment_type) form.append('enrollment_type', formData.enrollment_type);
        if (formData.department_id) form.append('department', formData.department_id);
        if (formData.form_id) form.append('form', formData.form_id);
        if (formData.elective_subjects && formData.elective_subjects.length > 0) {
          formData.elective_subjects.forEach(id => form.append('elective_subjects', id));
        }
        form.append('guardian_title', formData.guardian_title);
        form.append('guardian_name', formData.guardian_name);
        form.append('guardian_relationship', formData.guardian_relationship);
        if (formData.guardian_phone) form.append('guardian_phone', formData.guardian_phone);
        if (formData.residential_address) form.append('residential_address', formData.residential_address);
        if (formData.previous_school) form.append('previous_school', formData.previous_school);
        
        // Files
        if (formData.birth_certificate) form.append('birth_certificate', formData.birth_certificate);
        if (formData.report_card) form.append('report_card', formData.report_card);
        if (formData.bece_result) form.append('bece_result', formData.bece_result);
        
        // Email automation
        form.append('send_credentials_email', formData.send_credentials_email);

        const apiRegisterStudent = isVP ? vpRegisterStudentProfile : registerStudentProfile;
        const response = await apiRegisterStudent(form);
        
        // Show success summary with auto-generated credentials
        setGeneratedCreds({
          username: response.user_username,
          password: response.user_password || 'Already set',
          name: `${formData.first_name} ${formData.last_name}`,
          role: 'STUDENT',
          emailStatus: response.credentials_email_status || (formData.send_credentials_email ? 'failed' : 'skipped'),
          emailSent: Boolean(response.credentials_email_sent),
          emailError: response.credentials_email_error || '',
          emailRecipient: response.credentials_email_recipient || formData.email || '',
        });
        setError('');
        notify('🎉 Student enrolled successfully!', 'success');
        setStep(3);
      } else {
        // Staff onboarding path (teaching + non-teaching)
        const form = new FormData();
        const targetSchool = schoolId || formData.school_id;
        if (targetSchool) form.append('school', targetSchool);

        // Map to StaffProfileAdminSerializer expectations (user_ prefix for auth)
        form.append('user_first_name', formData.first_name);
        form.append('user_last_name', formData.last_name);
        if (formData.other_names) form.append('user_other_names', formData.other_names);
        if (formData.email) form.append('user_email', formData.email);
        if (formData.username) form.append('user_username', formData.username);
        if (formData.password) form.append('user_password', formData.password);
        
        // Staff category (teaching vs non-teaching)
        form.append('staff_category', formData.staff_category);
        
        // Metadata fields
        form.append('hire_date', new Date().toISOString().split('T')[0]); // Default to today
        if (formData.department_id) form.append('department', formData.department_id);
        form.append('qualification', formData.qualification);
        if (formData.staff_category === 'TEACHING') {
          form.append('specialization', formData.specialization);
        }
        
        // Extended Standards
        if (formData.date_of_birth) form.append('date_of_birth', formData.date_of_birth);
        if (formData.nationality) form.append('nationality', formData.nationality);
        if (formData.national_id) form.append('national_id', formData.national_id);
        if (formData.marital_status) form.append('marital_status', formData.marital_status);
        if (formData.designation) form.append('designation', formData.designation);
        if (formData.employment_type) form.append('employment_type', formData.employment_type);
        if (formData.emergency_contact_name) form.append('emergency_contact_name', formData.emergency_contact_name);
        if (formData.emergency_contact_phone) form.append('emergency_contact_phone', formData.emergency_contact_phone);
        
        // Automation Triggers
        form.append('send_credentials_email', formData.send_credentials_email);

        const apiRegisterStaff = isVP ? vpRegisterTeacherProfile : registerTeacherProfile;
        const response = await apiRegisterStaff(form);
        const categoryLabel = formData.staff_category === 'TEACHING' ? 'Teaching staff' : 'Non-teaching staff';
        setGeneratedCreds({
          username: response.user_username || formData.username,
          password: formData.password || 'Already set',
          name: `${formData.first_name} ${formData.last_name}`,
          role: 'STAFF',
          staffCategory: formData.staff_category,
          emailStatus: response.credentials_email_status || (formData.send_credentials_email ? 'failed' : 'skipped'),
          emailSent: Boolean(response.credentials_email_sent),
          emailError: response.credentials_email_error || '',
          emailRecipient: response.credentials_email_recipient || formData.email || '',
        });
        setError('');
        notify(`🎉 ${categoryLabel} account created successfully!`, 'success');
        setStep(3);
      }
    } catch (err) {
      console.error(err);
      let errMsg = err.message || 'An unexpected error occurred during registration.';
      if (err.response?.data) {
        const data = err.response.data;
        if (typeof data === 'string') {
          errMsg = data;
        } else if (data.detail) {
          errMsg = data.detail;
        } else if (typeof data === 'object') {
          const entries = Object.entries(data);
          if (entries.length > 0) {
            const [key, val] = entries[0];
            errMsg = `${key !== 'non_field_errors' ? `${key}: ` : ''}${Array.isArray(val) ? val[0] : val}`;
          }
        }
      }
      const formattedError = `Registration failed: ${errMsg}`;
      setError(formattedError);
      notify(formattedError, 'error');
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    } finally {
      setLoading(false);
    }
  };

  const nextStep = () => { setError(''); setStep(2); };
  const prevStep = () => { setError(''); setStep(1); };

  return (
    <PremiumModal 
      isOpen={isOpen} 
      onClose={onClose} 
      title={role === 'STUDENT' ? 'Add Student' : 'Add Staff Member'}
      maxWidth="600px"
      closeOnOverlayClick={false}
    >
      <div className="registration-progress-bar">
        <div className={`progress-segment ${step >= 1 ? 'active' : ''}`} />
        <div className={`progress-segment ${step >= 2 ? 'active' : ''}`} />
        {role === 'STUDENT' && <div className={`progress-segment ${step >= 3 ? 'active' : ''}`} />}
      </div>

      <form onSubmit={handleSubmit} className="registration-form-stack">
        {error && (
          <div className="registration-error-toast">
            <ShieldAlert className="u-w-4 u-h-4" /> {error}
          </div>
        )}

        {step === 1 ? (
          <div className="registration-form-stack step-slide-in">
            {canRegisterStudent && canRegisterStaff && (
              <div className="role-selector-group">
                <button 
                  type="button" 
                  onClick={() => setRole('STUDENT')} 
                  className={`role-tab-btn ${role === 'STUDENT' ? 'active' : ''}`}
                >
                  Student
                </button>
                <button 
                  type="button" 
                  onClick={() => setRole('STAFF')} 
                  className={`role-tab-btn ${role === 'STAFF' ? 'active' : ''}`}
                >
                  Staff
                </button>
              </div>
            )}

            <div className="form-category-section category-institutional">
              <div className="input-field-group">
                <label className="field-label">Institutional Context (Target School) <span className="req-ast">*</span></label>
                {!schoolId && user?.is_superuser ? (
                  <select 
                    required 
                    className="premium-input" 
                    value={formData.school_id} 
                    onChange={e => setFormData({...formData, school_id: e.target.value})}
                  >
                    <option value="">Select Target School</option>
                    {lookups.schools.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.subdomain})</option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input readOnly disabled className="premium-input u-opacity-60" value={schoolName || 'Detecting...'} />
                    <p className="u-text-10px u-text-text-muted u-mt-1 u-uppercase u-tracking-widest u-font-bold">School ID: {schoolId || 'N/A'}</p>
                  </>
                )}
              </div>
            </div>

            <div className="form-category-section category-identity">
              <div className="form-grid-2">
                <div className="input-field-group">
                  <label className="field-label">First Name <span className="req-ast">*</span></label>
                  <input required className="premium-input" value={formData.first_name} onChange={e => setFormData({...formData, first_name: e.target.value})} />
                </div>
                <div className="input-field-group">
                  <label className="field-label">Last Name <span className="req-ast">*</span></label>
                  <input required className="premium-input" value={formData.last_name} onChange={e => setFormData({...formData, last_name: e.target.value})} />
                </div>
              </div>

              <div className="input-field-group">
                <label className="field-label">Other Names (Optional)</label>
                <input className="premium-input" value={formData.other_names} onChange={e => setFormData({...formData, other_names: e.target.value})} />
              </div>

              <div className="input-field-group">
                <label className="field-label">Email Address (Optional for Students)</label>
                <input type="email" className="premium-input" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
              </div>
            </div>

            <div className={`identity-hub-card status-${credentialStatus}`}>
              {credentialStatus === 'idling' ? (
                <div className="identity-hub-idle">
                  <PremiumButton 
                    type="button" 
                    variant="glass" 
                    fullWidth 
                    onClick={() => triggerCredentialValidation()}
                    disabled={!formData.first_name || !formData.last_name}
                  >
                    Generate Login Credentials for {formData.first_name || '...'}
                  </PremiumButton>
                  <p className="u-text-10px u-text-text-muted u-mt-2 u-text-center u-uppercase u-tracking-widest u-font-bold">
                    Username and temporary password will be generated
                  </p>
                </div>
              ) : credentialStatus === 'generating' ? (
                <div className="identity-hub-generating">
                  <div className="pulse-loader" />
                  <span className="u-text-sm u-font-medium u-animate-pulse">Generating credentials...</span>
                </div>
              ) : credentialStatus === 'error' ? (
                <div className="identity-hub-error">
                  <div className="u-flex u-items-center u-gap-3 u-text-red-500 u-mb-3">
                    <ShieldAlert className="u-w-5 u-h-5" />
                    <span className="u-text-sm u-font-bold">Conflict or Connection Failure</span>
                  </div>
                  <PremiumButton type="button" variant="glass" onClick={() => triggerCredentialValidation()}>
                    Retry Generation
                  </PremiumButton>
                </div>
              ) : (
                <div className="identity-hub-validated step-slide-in">
                  <div className="u-flex u-items-center u-justify-between u-mb-4">
                    <div className="u-flex u-items-center u-gap-2 u-text-green-500">
                      <CheckCircle className="u-w-5 u-h-5" />
                      <span className="u-text-sm u-font-bold u-uppercase u-tracking-tighter">Credentials Ready</span>
                    </div>
                    {isUsernameTaken && <span className="u-text-10px u-text-accent-gold u-font-bold u-bg-accent-gold-10 u-px-2 u-py-0-5 u-rounded">Handle Varied for Uniqueness</span>}
                    {isEmailTaken && <span className="u-text-10px u-text-red-500 u-font-bold u-bg-red-500-10 u-px-2 u-py-0-5 u-rounded">Email Collision Detected</span>}
                  </div>

                  {isEmailTaken && (
                    <div className="identity-hub-card status-error u-mb-4 u-border-red-500-30">
                      <div className="u-flex u-items-center u-gap-2 u-text-red-500 u-mb-1">
                        <AlertTriangle className="u-w-4 u-h-4" />
                        <span className="u-text-xs u-font-bold u-uppercase">Institutional Duplicate</span>
                      </div>
                      <p className="u-text-10px u-text-text-muted">
                        This email address is already registered within this institution. 
                        Please utilize a unique administrative contact to proceed.
                      </p>
                    </div>
                  )}

                  <div className="form-grid-2">
                    <div className="input-field-group">
                      <label className="field-label">Username</label>
                      <input 
                        className={`premium-input u-font-mono ${isUsernameTaken ? 'u-border-accent-gold' : ''}`} 
                        value={formData.username} 
                        onChange={e => {
                          setFormData({...formData, username: e.target.value});
                          setCredentialStatus('idling'); // Require re-validation if edited
                        }} 
                      />
                    </div>
                    <div className="input-field-group">
                      <label className="field-label">Temporary Password</label>
                      <input 
                        type="text" 
                        className="premium-input u-font-mono" 
                        value={formData.password} 
                        onChange={e => setFormData({...formData, password: e.target.value})} 
                      />
                    </div>
                  </div>
                  <div className={`identity-hub-email-toggle u-mt-4 u-pt-4 u-border-t u-border-white-10`}>
                    <div className="u-flex u-items-center u-gap-3">
                        <input 
                          type="checkbox" 
                          id="send-email-trigger"
                          className="u-w-4 u-h-4 accent-accent-gold"
                          checked={formData.send_credentials_email}
                          onChange={e => setFormData({...formData, send_credentials_email: e.target.checked})}
                        />
                        <label htmlFor="send-email-trigger" className="u-text-xs u-font-bold u-text-white u-cursor-pointer">
                          Email login credentials to {role.toLowerCase()} automatically
                        </label>
                    </div>
                    <p className="u-text-10px u-text-text-muted u-mt-1 u-ml-7 u-uppercase u-tracking-tighter">
                      Requires a valid email address in the field above.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="registration-error-toast bottom-toast">
                <ShieldAlert className="u-w-5 u-h-5 u-flex-shrink-0" />
                <div>
                  <strong style={{ display: 'block', fontWeight: 700, marginBottom: '0.2rem', color: '#f87171' }}>Action Required</strong>
                  <span>{error}</span>
                </div>
              </div>
            )}
            <PremiumButton 
              type="button" 
              variant="primary" 
              fullWidth 
              onClick={nextStep}
              disabled={credentialStatus !== 'validated' || isEmailTaken}
            >
              {role === 'STUDENT' ? 'Continue to Academic Placement' : 'Continue to Staff Details'} <ArrowRight className="u-ml-2 u-w-4 u-h-4" />
            </PremiumButton>
          </div>
        ) : step === 2 ? (
          <div className="registration-form-stack step-slide-in">
            <div className="form-category-section category-bio">
              <div className="form-grid-2">
                <div className="input-field-group">
                  <label className="field-label">Gender <span className="req-ast">*</span></label>
                  <select className="premium-input" value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value})}>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </div>

                <div className="input-field-group">
                  <label className="field-label">Date of Birth <span className="req-ast">*</span></label>
                  <input type="date" required className="premium-input" value={formData.date_of_birth} onChange={e => setFormData({...formData, date_of_birth: e.target.value})} />
                </div>
              </div>
            </div>

            {role === 'STAFF' && (
              <div className="form-category-section category-staff-hero">
                <div className="staff-category-hero-title">
                  <span>Primary Staff Designation</span>
                  <span className="req-ast">*</span>
                </div>

                <div className="staff-category-cards-grid">
                  <div
                    onClick={() => setFormData({ ...formData, staff_category: 'TEACHING', designation: 'SUBJECT_TEACHER' })}
                    className={`staff-hero-card ${formData.staff_category === 'TEACHING' ? 'active-teaching' : ''}`}
                  >
                    <div className="staff-hero-icon teaching">
                      <GraduationCap size={22} />
                    </div>
                    <div className="staff-hero-details">
                      <div className="staff-hero-name">Teaching Staff</div>
                      <div className="staff-hero-desc">Subject Teachers, Form Tutors, HODs, & Academic Instructors</div>
                    </div>
                    <div className="staff-hero-check">
                      {formData.staff_category === 'TEACHING' && <CheckCircle size={18} />}
                    </div>
                  </div>

                  <div
                    onClick={() => setFormData({ ...formData, staff_category: 'NON_TEACHING', designation: 'ADMIN_STAFF', specialization: 'OTHER' })}
                    className={`staff-hero-card ${formData.staff_category === 'NON_TEACHING' ? 'active-admin' : ''}`}
                  >
                    <div className="staff-hero-icon admin">
                      <Briefcase size={22} />
                    </div>
                    <div className="staff-hero-details">
                      <div className="staff-hero-name">Non-Teaching Staff</div>
                      <div className="staff-hero-desc">Finance, HR, Security, Facilities, Transport, IT, & Support Personnel</div>
                    </div>
                    <div className="staff-hero-check">
                      {formData.staff_category === 'NON_TEACHING' && <CheckCircle size={18} />}
                    </div>
                  </div>
                </div>

                <div className={`staff-category-hint ${formData.staff_category === 'NON_TEACHING' ? 'hint-admin' : 'hint-teaching'}`}>
                  {formData.staff_category === 'TEACHING' ? (
                    <>
                      <GraduationCap size={14} />
                      <span><strong>Teaching Role Active:</strong> Unlocks subject markbooks, grading registers, and class form assignments.</span>
                    </>
                  ) : (
                    <>
                      <Briefcase size={14} />
                      <span><strong>Administrative Role Active:</strong> Configured for non-teaching operations, finance, or administrative rosters. Academic markbooks will be bypassed.</span>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="form-category-section category-academic">
              <div className="form-grid-2">
                <div className="input-field-group">
                  <label className="field-label">Department Assignment <span className="req-ast">*</span></label>
                  <select required className="premium-input" value={formData.department_id} onChange={e => setFormData({ ...formData, department_id: e.target.value })}>
                    <option value="">Select Department</option>
                    {role === 'STAFF' ? (
                      <>
                        {formData.staff_category === 'TEACHING' ? (
                          <optgroup label="Academic & Teaching Departments">
                            {lookups.depts.filter(d => d.category !== 'ADMINISTRATIVE').map(d => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                          </optgroup>
                        ) : (
                          <optgroup label="Administrative & Operational Divisions">
                            {lookups.depts.filter(d => d.category === 'ADMINISTRATIVE').map(d => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    ) : (
                      lookups.depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)
                    )}
                  </select>
                </div>
                {role === 'STUDENT' && (
                  <div className="input-field-group">
                    <label className="field-label">Residency Status <span className="req-ast">*</span></label>
                    <select required className="premium-input" value={formData.enrollment_type} onChange={e => setFormData({...formData, enrollment_type: e.target.value})}>
                      <option value="DAY">Day Student</option>
                      <option value="BOARDING">Boarding Student</option>
                    </select>
                  </div>
                )}
              </div>

              {role === 'STAFF' ? (
                <div className="form-grid-2">
                  <div className="input-field-group">
                    <label className="field-label">Qualification <span className="req-ast">*</span></label>
                    <select required className="premium-input" value={formData.qualification} onChange={e => setFormData({...formData, qualification: e.target.value})}>
                      <option value="CERTIFICATE">Certificate</option>
                      <option value="DIPLOMA">Diploma</option>
                      <option value="HND">HND</option>
                      <option value="DEGREE">Bachelor Degree</option>
                      <option value="MASTERS">Masters Degree</option>
                      <option value="PHD">PhD</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  {isTeachingStaff && (
                    <div className="input-field-group">
                      <label className="field-label">Specialization <span className="req-ast">*</span></label>
                      <select required className="premium-input" value={formData.specialization} onChange={e => setFormData({...formData, specialization: e.target.value})}>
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
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-grid-2">
                  <div className="input-field-group">
                    <label className="field-label">Class / Form Placement <span className="req-ast">*</span></label>
                    <select required className="premium-input" value={formData.form_id} onChange={e => setFormData({...formData, form_id: e.target.value})}>
                      <option value="">Select Class</option>
                      {lookups.forms.filter(f => !formData.department_id || f.department === parseInt(formData.department_id)).map(f => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="input-field-group">
                    <label className="field-label">Previous School</label>
                    <input className="premium-input" value={formData.previous_school} onChange={e => setFormData({...formData, previous_school: e.target.value})} />
                  </div>
                </div>
              )}
            </div>

            {role === 'STUDENT' && formData.form_id && (
              <div className="elective-track-section">
                <label className="field-label">
                  🎯 Elective Subjects Track (Select any applicable electives for this student)
                </label>
                <div className="elective-track-container">
                  {lookups.subjects
                    .filter(s => !s.is_core && (!s.forms || s.forms.length === 0 || s.forms.some(f => (f.id || f) == formData.form_id)))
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
                  {lookups.subjects.filter(s => !s.is_core && (!s.forms || s.forms.length === 0 || s.forms.some(f => (f.id || f) == formData.form_id))).length === 0 && (
                    <span style={{ fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>No elective subjects mapped to this class.</span>
                  )}
                </div>
              </div>
            )}

            {role === 'STUDENT' && (
              <div className="form-category-section category-guardian">
                <div className="form-grid-2">
                  <div className="input-field-group">
                    <label className="field-label">Guardian Name <span className="req-ast">*</span></label>
                    <input required className="premium-input" value={formData.guardian_name} onChange={e => setFormData({...formData, guardian_name: e.target.value})} />
                  </div>
                  <div className="input-field-group">
                    <label className="field-label">Primary Phone <span className="req-ast">*</span></label>
                    <input required className="premium-input" value={formData.guardian_phone} onChange={e => setFormData({...formData, guardian_phone: e.target.value})} />
                  </div>
                </div>
              </div>
            )}

            {role === 'STAFF' && (
              <>
                <div className="form-category-section category-identity">
                  <div className="form-section-label">Personal & Legal Compliance</div>
                  <div className="form-grid-2">
                    <div className="input-field-group">
                      <label className="field-label">Nationality <span className="req-ast">*</span></label>
                      <select required className="premium-input" value={formData.nationality} onChange={e => setFormData({...formData, nationality: e.target.value})}>
                        <option value="GHANAIAN">Ghanaian</option>
                        <option value="NIGERIAN">Nigerian</option>
                        <option value="BRITISH">British</option>
                        <option value="AMERICAN">American</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div className="input-field-group">
                      <label className="field-label">National ID (SSNIT/Ghana Card) <span className="req-ast">*</span></label>
                      <input required className="premium-input" placeholder="e.g. GHA-72611..." value={formData.national_id} onChange={e => setFormData({...formData, national_id: e.target.value})} />
                    </div>
                  </div>
                  <div className="input-field-group">
                    <label className="field-label">Marital Status <span className="req-ast">*</span></label>
                    <select required className="premium-input" value={formData.marital_status} onChange={e => setFormData({...formData, marital_status: e.target.value})}>
                      <option value="SINGLE">Single</option>
                      <option value="MARRIED">Married</option>
                      <option value="DIVORCED">Divorced</option>
                      <option value="WIDOWED">Widowed</option>
                    </select>
                  </div>
                </div>

                <div className="form-category-section category-institutional">
                  <div className="form-section-label">Employment & Professional Logic</div>
                  <div className="form-grid-2">
                    <div className="input-field-group">
                      <label className="field-label">Primary Designation <span className="req-ast">*</span></label>
                      <select required className="premium-input" value={formData.designation} onChange={e => setFormData({...formData, designation: e.target.value})}>
                        {isTeachingStaff ? (
                          <>
                            <option value="SUBJECT_TEACHER">Subject Teacher</option>
                            <option value="CLASS_TEACHER">Class Teacher</option>
                            <option value="HOD">Head of Department (HOD)</option>
                          </>
                        ) : (
                          <>
                            <option value="ADMIN_STAFF">Administrative Staff</option>
                            <option value="OTHER">Other</option>
                          </>
                        )}
                      </select>
                    </div>
                    <div className="input-field-group">
                      <label className="field-label">Employment Basis <span className="req-ast">*</span></label>
                      <select required className="premium-input" value={formData.employment_type} onChange={e => setFormData({...formData, employment_type: e.target.value})}>
                        <option value="FULL_TIME">Full-time</option>
                        <option value="PART_TIME">Part-time</option>
                        <option value="CONTRACT">Contract</option>
                        <option value="INTERN">Intern</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="form-category-section category-guardian">
                  <div className="form-section-label">Emergency Contact</div>
                  <div className="form-grid-2">
                    <div className="input-field-group">
                      <label className="field-label">Contact Name <span className="req-ast">*</span></label>
                      <input required className="premium-input" value={formData.emergency_contact_name} onChange={e => setFormData({...formData, emergency_contact_name: e.target.value})} />
                    </div>
                    <div className="input-field-group">
                      <label className="field-label">Emergency Phone <span className="req-ast">*</span></label>
                      <input required className="premium-input" value={formData.emergency_contact_phone} onChange={e => setFormData({...formData, emergency_contact_phone: e.target.value})} />
                    </div>
                  </div>
                </div>


              </>
            )}

            {role === 'STUDENT' && (
              <div className="form-category-section category-docs">
                <div className="form-section-label">Required Documentation (Max 2MB)</div>
                <div className="document-upload-grid">
                  <div className="input-field-group">
                    <label className="field-label u-flex u-items-center u-gap-2">
                      <FileText className="u-w-3 u-h-3" /> Birth Certificate
                    </label>
                    <div className="file-input-wrapper">
                      <input type="file" id="bc-upload" className="u-hidden" onChange={e => handleFileChange(e, 'birth_certificate')} />
                      <label htmlFor="bc-upload" className={`file-drop-zone ${formData.birth_certificate ? 'filled' : ''}`}>
                        {formData.birth_certificate ? <CheckCircle className="u-text-accent-gold u-w-5 u-h-5" /> : <Upload className="u-w-5 u-h-5" />}
                        <span>{formData.birth_certificate ? 'Uploaded' : 'Select File'}</span>
                      </label>
                    </div>
                  </div>
                  <div className="input-field-group">
                    <label className="field-label u-flex u-items-center u-gap-2">
                      <FileText className="u-w-3 u-h-3" /> Report Card
                    </label>
                    <div className="file-input-wrapper">
                      <input type="file" id="rc-upload" className="u-hidden" onChange={e => handleFileChange(e, 'report_card')} />
                      <label htmlFor="rc-upload" className={`file-drop-zone ${formData.report_card ? 'filled' : ''}`}>
                        {formData.report_card ? <CheckCircle className="u-text-accent-gold u-w-5 u-h-5" /> : <Upload className="u-w-5 u-h-5" />}
                        <span>{formData.report_card ? 'Uploaded' : 'Select File'}</span>
                      </label>
                    </div>
                  </div>
                  <div className="input-field-group">
                    <label className="field-label u-flex u-items-center u-gap-2">
                      <FileText className="u-w-3 u-h-3" /> BECE Result
                    </label>
                    <div className="file-input-wrapper">
                      <input type="file" id="bece-upload" className="u-hidden" onChange={e => handleFileChange(e, 'bece_result')} />
                      <label htmlFor="bece-upload" className={`file-drop-zone ${formData.bece_result ? 'filled' : ''}`}>
                        {formData.bece_result ? <CheckCircle className="u-text-accent-gold u-w-5 u-h-5" /> : <Upload className="u-w-5 u-h-5" />}
                        <span>{formData.bece_result ? 'Uploaded' : 'Select File'}</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div ref={errorRef} className="registration-error-toast bottom-toast">
                <ShieldAlert className="u-w-5 u-h-5 u-flex-shrink-0" />
                <div>
                  <strong style={{ display: 'block', fontWeight: 700, marginBottom: '0.2rem', color: '#f87171' }}>Action Required</strong>
                  <span>{error}</span>
                </div>
              </div>
            )}
            <div className="modal-action-row">
              <PremiumButton type="button" variant="glass" style={{ flex: 1 }} onClick={prevStep}>
                <ArrowLeft className="u-mr-2 u-w-4 u-h-4" /> Back
              </PremiumButton>
              <PremiumButton 
                type="submit" 
                variant="primary" 
                style={{ flex: 2 }} 
                loading={loading}
                disabled={loading}
              >
                {role === 'STUDENT' ? 'Finalize Enrollment' : 'Create Teacher Account'}
              </PremiumButton>
            </div>
          </div>
        ) : (
          <div className="registration-success-summary step-slide-in">
            <div className="success-icon-wrapper">
              <CheckCircle className="u-w-16 u-h-16 u-text-accent-gold u-animate-bounce" />
            </div>
            <h3 className="u-text-xl u-font-bold u-text-center u-mt-4">
              {role === 'STAFF' ? 'Staff Member Added Successfully' : 'Enrollment Successful'}
            </h3>
            <p className="u-text-text-muted u-text-center u-mb-6">
               Login credentials generated for {generatedCreds?.name}.
            </p>

            {generatedCreds?.emailSent && (
              <div className="registration-status-toast success">
                <CheckCircle className="u-w-4 u-h-4" />
                Credentials were emailed successfully to {generatedCreds?.emailRecipient}.
              </div>
            )}

            {generatedCreds?.emailStatus === 'failed' && (
              <div className="registration-status-toast warning">
                <ShieldAlert className="u-w-4 u-h-4" />
                Profile was created, but credential email delivery failed.
                {generatedCreds?.emailError ? ` ${generatedCreds.emailError}` : ''}
              </div>
            )}

            {generatedCreds?.emailStatus === 'skipped' && formData.email && (
              <div className="registration-status-toast info">
                <ShieldAlert className="u-w-4 u-h-4" />
                Automatic credential email delivery was skipped.
              </div>
            )}
            
            <div className="credentials-box">
              <div className="credential-item">
                <span className="label">Username</span>
                <div className="value-row">
                  <code className="u-text-accent-gold">{generatedCreds?.username}</code>
                  <button type="button" onClick={() => copyToClipboard(generatedCreds?.username)} className="copy-btn">
                    {copyFeedback ? <CheckCircle className="u-w-4 u-h-4" /> : <Copy className="u-w-4 u-h-4" />}
                  </button>
                </div>
              </div>
              <div className="credential-item u-mt-4">
                <span className="label">Temporary Password</span>
                <div className="value-row">
                  <code className="u-text-accent-gold">{generatedCreds?.password}</code>
                  <button type="button" onClick={() => copyToClipboard(generatedCreds?.password)} className="copy-btn">
                    {copyFeedback ? <CheckCircle className="u-w-4 u-h-4" /> : <Copy className="u-w-4 u-h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <p className="u-text-10px u-text-accent-gold-60 u-text-center u-mt-6 u-uppercase u-tracking-widest u-font-bold">
              {role === 'STAFF'
                ? (generatedCreds?.emailSent
                    ? 'Email delivery completed. Keep these credentials on record.'
                    : 'Share these credentials with the staff member manually if email delivery did not complete.')
                : 'Share these credentials with the parent or student immediately.'}
            </p>

            <PremiumButton 
              type="button" 
              variant="primary" 
              fullWidth 
              className="u-mt-8"
              onClick={() => {
                if (onSuccess) onSuccess();
                setFormData(initialFormData); // Clear fields on success
                onClose();
              }}
            >
              Close Hub
            </PremiumButton>
          </div>
        )}
      </form>
    </PremiumModal>
  );
}

