import React, { useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, 
  Palette, 
  Library, 
  Calendar, 
  CheckCircle, 
  CheckCircle2,
  Upload, 
  ArrowLeft,
  ArrowRight, 
  Loader2, 
  Sparkles,
  School as SchoolIcon,
  AlertCircle,
  X,
  RefreshCcw,
  ShieldAlert,
  Edit2
} from 'lucide-react';
import { updateInstitutionalIdentity, applyAcademicTemplate, bypassOnboarding, syncAssignments } from '../../api/admin/onboarding';
import { createYear, createTerm, getYears, getTerms, updateYear, updateTerm, forceArchiveYear, closeTerm } from '../../api/admin/academics';
import { useAuthStore } from '../../store/authStore';
import './SetupWizard.css';

export default function SetupWizard({ onComplete }) {
  const { schoolDetails, temporalDetails, roadmap, checkOnboardingStatus } = useAuthStore();
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isConfirmingAcademic, setIsConfirmingAcademic] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  
  // Master Calendar Seeds
  const [availableYears, setAvailableYears] = useState([]);
  const [availableTerms, setAvailableTerms] = useState([]);

  React.useEffect(() => {
    const fetchCalendar = async () => {
      try {
        const [yData, tData] = await Promise.all([
          getYears({ include_all: 'true' }), 
          getTerms({ include_all: 'true' })
        ]);
        setAvailableYears(yData?.results || (Array.isArray(yData) ? yData : []));
        setAvailableTerms(tData?.results || (Array.isArray(tData) ? tData : []));
      } catch (err) {
        console.error("Master calendar sync failure:", err);
      }
    };
    fetchCalendar();
  }, []);

  // Automatic Calibration Engine
  const suggestAcademicContext = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed (0 is Jan)
    
    let suggestedYearLabel = '';
    let suggestedTerm = 'FIRST_TERM';
    let suggestedStart = '';
    let suggestedEnd = '';

    // Logic: Academic years typically start in September
    if (currentMonth >= 8) { // Sept - Dec
      suggestedYearLabel = `${currentYear}/${currentYear + 1}`;
      suggestedTerm = 'FIRST_TERM';
      suggestedStart = `${currentYear}-09-01`;
      suggestedEnd = `${currentYear}-12-15`;
    } else if (currentMonth >= 0 && currentMonth <= 3) { // Jan - April
      suggestedYearLabel = `${currentYear - 1}/${currentYear}`;
      suggestedTerm = 'SECOND_TERM';
      suggestedStart = `${currentYear - 1}-09-01`;
      suggestedEnd = `${currentYear}-04-15`;
    } else { // May - August
      suggestedYearLabel = `${currentYear - 1}/${currentYear}`;
      suggestedTerm = 'THIRD_TERM';
      suggestedStart = `${currentYear - 1}-09-01`;
      suggestedEnd = `${currentYear}-08-15`;
    }

    return { suggestedYearLabel, suggestedTerm, suggestedStart, suggestedEnd };
  };

  const generateDecade = () => {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let i = -1; i < 9; i++) {
      years.push(`${currentYear + i}/${currentYear + i + 1}`);
    }
    return years;
  };
  const decadeOptions = generateDecade();
  
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Not set';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      month: 'long', 
      day: 'numeric', 
      year: 'numeric' 
    });
  };

  const isYearExhausted = (yLabel) => {
    const existing = availableYears.find(y => y.year === yLabel);
    if (!existing) return false;
    const terms = availableTerms.filter(t => t.year === existing.id);
    return terms.some(t => t.term === 'THIRD_TERM');
  };


  const isTermFulfilled = (tEnum) => {
    if (!selectedYearId) return false;
    return availableTerms.some(t => t.year === selectedYearId && t.term === tEnum);
  };

  // Clear alerts on step change
  React.useEffect(() => {
    setError('');
    setSuccess('');

    // If we reach Step 4 and have no data, run the auto-calculation
    if (temporalDetails?.year_label) {
      setYearLabel(temporalDetails.year_label);
      setYearStartsAt(temporalDetails.year_start || '');
      setYearEndedAt(temporalDetails.year_end || '');
      // Also restore the year ID so updateYear is used instead of createYear
      if (temporalDetails?.year_id) {
        setSelectedYearId(temporalDetails.year_id);
      }
    }

    if (currentStep === 4 && availableYears.length > 0) {
      // Prefer the next INACTIVE stub year (the one auto-created during promotion seeding).
      // Fall back to the first available year if none is inactive.
      const nextInactiveYear = availableYears.find(
        y => y.year_status === 'INACTIVE' || (!y.is_active && y.year_status !== 'ARCHIVED')
      );
      const latest = nextInactiveYear || availableYears[0];

      const suggestedYear = latest.year;
      const suggestedYearStart = latest.starts_at || '';
      const suggestedYearEnd = latest.ended_at || '';
      
      const suggestedTerm = 'FIRST_TERM';
      
      // Auto-calc 3 months for term 1
      let suggestedTermEnd = '';
      if (suggestedYearStart) {
        const d = new Date(suggestedYearStart);
        d.setMonth(d.getMonth() + 3);
        suggestedTermEnd = d.toISOString().split('T')[0];
      }

      setYearLabel(suggestedYear);
      setYearStartsAt(suggestedYearStart);
      setYearEndedAt(suggestedYearEnd);
      // CRITICAL: wire up the existing year ID so handleAcademicFinish
      // calls updateYear (PATCH) instead of createYear (POST), preventing
      // the overlap/duplicate validation error.
      setSelectedYearId(latest.id || '');
      setTermEnum(suggestedTerm);
      setTermStartsOn('');
      setTermEndsOn('');
    }
  }, [currentStep, availableYears]);

  // Sync identity fields when school details are loaded
  React.useEffect(() => {
    if (schoolDetails) {
      setMotto(schoolDetails.motto || '');
      setTagline(schoolDetails.tagline || '');
      setPhoneNumber(schoolDetails.phone_number || '');
      setContactEmail(schoolDetails.contact_email || '');
      setAddress(schoolDetails.address || '');
      setLogoPreview(schoolDetails.logo || null);
      setPrimaryColor(schoolDetails.primary_color || '#06b6d4');
      setSecondaryColor(schoolDetails.secondary_color || '#0f172a');
    }
  }, [schoolDetails]);
  
  // Step 1: Identity & Contact
  const [motto, setMotto] = useState(schoolDetails?.motto || '');
  const [tagline, setTagline] = useState(schoolDetails?.tagline || '');
  const [phoneNumber, setPhoneNumber] = useState(schoolDetails?.phone_number || '');
  const [contactEmail, setContactEmail] = useState(schoolDetails?.contact_email || '');
  const [address, setAddress] = useState(schoolDetails?.address || '');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(schoolDetails?.logo || null);
  const fileInputRef = useRef(null);

  // Step 2: Branding
  const [primaryColor, setPrimaryColor] = useState(schoolDetails?.primary_color || '#06b6d4');
  const [secondaryColor, setSecondaryColor] = useState(schoolDetails?.secondary_color || '#0f172a');

  // Step 4: Academic Foundation
  const [selectedYearId, setSelectedYearId] = useState(temporalDetails?.year_id || '');
  const [yearLabel, setYearLabel] = useState(temporalDetails?.year_label || '');
  const [yearStartsAt, setYearStartsAt] = useState(temporalDetails?.year_start || '');
  const [yearEndedAt, setYearEndedAt] = useState(temporalDetails?.year_end || '');
  
  const [selectedTermId, setSelectedTermId] = useState(temporalDetails?.term_id || '');
  const [termEnum, setTermEnum] = useState(temporalDetails?.term_enum || 'FIRST_TERM');
  const [termStartsOn, setTermStartsOn] = useState('');
  const [termEndsOn, setTermEndsOn] = useState('');

  // Broadened Deadlock Detection: Any active year that isn't the one we are currently trying to set up
  const conflictYear = useMemo(() => 
    availableYears.find(y => y.is_active && y.year !== yearLabel),
    [availableYears, yearLabel]
  );

  // A term is a "zombie" if it's in the conflict year and NOT locked yet
  const zombiedTerm = useMemo(() => 
    conflictYear ? availableTerms.find(t => t.year === conflictYear.id && !t.is_locked) : null,
    [conflictYear, availableTerms]
  );

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleStep1 = async (e) => {
    e.preventDefault();
    if (!logoPreview || !motto) {
      setError('A school logo and mission statement are mandatory for institutional identity.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const formData = new FormData();
      formData.append('motto', motto);
      formData.append('tagline', tagline);
      formData.append('phone_number', phoneNumber);
      formData.append('contact_email', contactEmail);
      formData.append('address', address);
      if (logoFile) formData.append('logo', logoFile);
      
      await updateInstitutionalIdentity(formData);
      setSuccess('Institutional identity and contact verified.');
      setTimeout(() => setCurrentStep(2), 800);
    } catch (err) {
      setError(err.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStep2 = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const formData = new FormData();
      formData.append('primary_color', primaryColor);
      formData.append('secondary_color', secondaryColor);
      await updateInstitutionalIdentity(formData);
      setSuccess('Visual branding applied.');
      setTimeout(() => setCurrentStep(3), 800);
    } catch (err) {
      setError(err.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateSelection = async (useTemplate) => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      if (useTemplate) {
        await applyAcademicTemplate();
        setSuccess('GES Template deployed successfully.');
      }
      setTimeout(() => setCurrentStep(4), 800);
    } catch (err) {
      setError(err.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  };


  const handleAcademicFinish = async (e) => {
    if (e) e.preventDefault();
    
    // --- SMART VALIDATION (Border Protection) ---
    const dYearStart = new Date(yearStartsAt);
    const dYearEnd = new Date(yearEndedAt);
    const dTermStart = new Date(termStartsOn);
    const dTermEnd = new Date(termEndsOn);

    if (!yearStartsAt || !yearEndedAt || !termStartsOn || !termEndsOn) {
        setError('Please provide all Start and End dates for both the Year and Term.');
        return;
    }

    if (dYearStart >= dYearEnd) {
        setError('Institutional Timeline Error: Year start must be before end date.');
        return;
    }
    if (dTermStart >= dTermEnd) {
        setError('Operational Cycle Error: Term start must be before end date.');
        return;
    }
    if (dTermStart < dYearStart) {
        setError(`Boundary Conflict: Term cannot start before the Year begins (${yearStartsAt}).`);
        return;
    }
    if (dTermEnd > dYearEnd) {
        setError(`Boundary Conflict: Term cannot end after the Year concludes (${yearEndedAt}).`);
        return;
    }

    // Phase 1: Confirmation
    if (!isConfirmingAcademic) {
        // --- SUSPICION ENGINE (Catching potential mistakes) ---
        let suspicion = '';
        const yearDurationDays = (dYearEnd - dYearStart) / (1000 * 60 * 60 * 24);
        const termDurationDays = (dTermEnd - dTermStart) / (1000 * 60 * 60 * 24);

        if (yearDurationDays < 180) suspicion = "This academic session seems unusually short (less than 6 months).";
        if (yearDurationDays > 400) suspicion = "This academic session seems unusually long (more than 13 months).";
        if (termDurationDays < 21) suspicion = "This term duration seems unusually short (less than 3 weeks).";
        if (termDurationDays > 150) suspicion = "This term duration seems unusually long (more than 5 months).";
        
        if (suspicion) {
            setError(`SUSPICIOUS CONFIGURATION: ${suspicion} Please verify your dates before proceeding.`);
        } else {
            setError('');
        }

        setIsConfirmingAcademic(true);
        return;
    }

    // Phase 2: Execution
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Resolve the year ID: prefer explicit selectedYearId, but also check
      // availableYears for a matching label in case the state was not wired up
      // (e.g., the auto-fill ran before availableYears loaded).
      let yearId = selectedYearId;
      if (!yearId) {
        const existingYear = availableYears.find(y => y.year === yearLabel);
        if (existingYear) {
          yearId = existingYear.id;
        }
      }

      if (!yearId) {
        // No existing year — create a fresh one
        const yr = await createYear({
          year: yearLabel,
          starts_at: yearStartsAt,
          ended_at: yearEndedAt,
          is_active: true,
          year_status: 'ACTIVE'
        });
        yearId = yr.id;
      } else {
        // Existing year stub — patch it to ACTIVE with the confirmed dates
        await updateYear(yearId, { 
            is_active: true, 
            year_status: 'ACTIVE',
            starts_at: yearStartsAt,
            ended_at: yearEndedAt
        });
      }

      await createTerm({
        year: yearId,
        term: termEnum,
        starts_on: termStartsOn,
        ends_on: termEndsOn,
        is_active: true
      });

      setSuccess('Academic infrastructure finalized.');
      setTimeout(() => setCurrentStep(5), 1000);
    } catch (err) {
      console.error('Foundation error:', err);
      setError(err.response?.data || err.message || 'Failed to finalize foundation.');
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async (shouldSync) => {
    setLoading(true);
    setError('');
    try {
      if (shouldSync) {
        const res = await syncAssignments();
        setSuccess(res.detail || 'Institutional settings synchronized.');
        setTimeout(() => setCurrentStep(6), 1500);
      } else {
        setCurrentStep(6);
      }
    } catch (err) {
      setError(err.response?.data || err.message || 'No previous settings found to synchronize.');
      setTimeout(() => setCurrentStep(6), 2500);
    } finally {
      setLoading(false);
    }
  };


  const handleSealZombiedTerm = async () => {
    if (!zombiedTerm) return;
    setLoading(true);
    setError('');
    try {
      // Force-seal the term (assuming results/reports are published in this emergency context)
      // Note: We use a simple payload; the backend close_term handles the logic.
      await closeTerm(zombiedTerm.id, { transition_date: new Date().toISOString().split('T')[0] });
      setSuccess(`${zombiedTerm.term} has been sealed.`);
      // Refresh state
      const [yData, tData] = await Promise.all([
        getYears({ include_all: 'true' }), 
        getTerms({ include_all: 'true' })
      ]);
      setAvailableYears(yData?.results || (Array.isArray(yData) ? yData : []));
      setAvailableTerms(tData?.results || (Array.isArray(tData) ? tData : []));
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to seal the term. Please ensure results are released.");
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveZombiedYear = async () => {
    if (!conflictYear) return;
    setLoading(true);
    setError('');
    try {
      await forceArchiveYear(conflictYear.id);
      setSuccess(`${conflictYear.year} has been force-closed. Operational lock released.`);
      // Re-fetch calendar to clear the zombied state
      const [yData, tData] = await Promise.all([
        getYears({ include_all: 'true' }), 
        getTerms({ include_all: 'true' })
      ]);
      setAvailableYears(yData?.results || (Array.isArray(yData) ? yData : []));
      setAvailableTerms(tData?.results || (Array.isArray(tData) ? tData : []));
    } catch (err) {
      const detail = err.response?.data?.detail || err.response?.data?.__all__?.[0] || "Failed to archive. Institutional lock remains active.";
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleFinalize = async () => {
    setLoading(true);
    try {
      // Force a server-side re-verification of the calibration status
      const data = await checkOnboardingStatus();
      
      if (data && data.setup_complete) {
        onComplete();
      } else {
        // If still false, the user might have missed a step (like Template)
        const checklist = data?.checklist || {};
        const missing = Object.entries(checklist)
          .filter(([_, val]) => !val)
          .map(([key]) => key.replace('_', ' '))
          .join(', ');
          
        setError(`Verification Incomplete: Missing ${missing}. Please ensure all calibration phases are finished.`);
      }
    } catch (err) {
      setError('Connection lost during final synchronization. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleBypass = async () => {
    setLoading(true);
    setError('');
    try {
      const bypassResult = await bypassOnboarding();
      const status = await checkOnboardingStatus();

      if (status?.setup_complete === false && !bypassResult?.success) {
        setError(status?.detail || 'Resume failed because institutional setup is still incomplete.');
        return;
      }

      onComplete();
    } catch (err) {
      const detail = err?.data?.detail || err?.detail || err?.message || 'Resume failed. Please re-verify the institutional setup.';
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <motion.div key="step1" className="setup-step-container" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }}>
            <div className="setup-wizard-header">
              <div className="setup-wizard-icon"><Building2 size={28} /></div>
              <h2 className="setup-wizard-title">Institutional Identity</h2>
              <p className="setup-wizard-subtitle">First, let's establish your school's official presence. A logo and motto are required.</p>
            </div>
            <form onSubmit={handleStep1}>
              <div className="setup-wizard-body">
                
                {temporalDetails?.year_label && (
                  <div className="context-alert-box">
                    <Sparkles className="context-alert-icon" size={24} />
                    <div className="context-alert-content">
                      <h4 className="context-alert-title">Existing Academic Context Detected</h4>
                      <p className="context-alert-desc">
                        We found active academic records for <strong>{temporalDetails.year_label}</strong>. You can bypass this wizard and resume command center operations immediately.
                      </p>
                      <button 
                        type="button" 
                        onClick={handleBypass}
                        disabled={loading}
                        className="context-resume-btn"
                      >
                        {loading ? <Loader2 className="u-animate-spin" size={12} /> : <>Resume Control <ArrowRight size={12} /></>}
                      </button>
                    </div>
                  </div>
                )}
                <div className="logo-upload-wrapper">
                  <div 
                    className="logo-upload-box"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {logoPreview ? (
                      <img src={logoPreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '8px' }} />
                    ) : (
                      <Upload className="logo-upload-icon" size={28} />
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" style={{ display: 'none' }} accept="image/*" onChange={handleLogoChange} />
                  <span className="logo-upload-hint">Upload School Logo *</span>
                </div>
                <div className="setup-form-group">
                  <label>School Motto</label>
                  <input type="text" className="setup-form-control" value={motto} onChange={e => setMotto(e.target.value)} placeholder="e.g. Knowledge is Power" required />
                </div>
                <div className="setup-form-group">
                  <label>School Mission Statement (Optional)</label>
                  <input type="text" className="setup-form-control" value={tagline} onChange={e => setTagline(e.target.value)} placeholder="e.g. Nurturing excellence, building tomorrow's leaders" />
                </div>
                <div className="u-grid u-grid-cols-2 u-gap-4">
                  <div className="setup-form-group">
                    <label>Contact Phone Number</label>
                    <input type="text" className="setup-form-control" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} placeholder="+233..." />
                  </div>
                  <div className="setup-form-group">
                    <label>Official Email Address</label>
                    <input type="email" className="setup-form-control" value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder="info@school.edu" />
                  </div>
                </div>
                <div className="setup-form-group">
                  <label>Physical Address</label>
                  <input type="text" className="setup-form-control" value={address} onChange={e => setAddress(e.target.value)} placeholder="e.g. 123 Education Lane, Accra" />
                </div>
              </div>
              <div className="setup-wizard-footer">
                <button type="submit" className="setup-btn" disabled={loading}>
                  {loading ? <Loader2 className="u-animate-spin" /> : <>Define Identity <ArrowRight size={18} /></>}
                </button>
              </div>
            </form>
          </motion.div>
        );

      case 2:
        return (
          <motion.div key="step2" className="setup-step-container" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Palette size={28} /></div>
                <h2 className="setup-wizard-title">Brand Skinning</h2>
                <p className="setup-wizard-subtitle">Skin the entire portal with your institution's traditional colors.</p>
            </div>
            <div className="setup-wizard-body">
              <div className="u-grid u-grid-cols-2 u-gap-4">
                <div className="setup-form-group">
                  <label>Primary Color</label>
                  <div className="u-flex u-items-center u-gap-3 u-bg-slate-800 u-p-2 u-rounded-lg">
                    <input type="color" className="u-w-10 u-h-10 u-border-0 u-bg-transparent u-cursor-pointer" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} />
                    <span className="u-text-xs u-font-mono">{primaryColor}</span>
                  </div>
                </div>
                <div className="setup-form-group">
                  <label>Secondary Color</label>
                  <div className="u-flex u-items-center u-gap-3 u-bg-slate-800 u-p-2 u-rounded-lg">
                    <input type="color" className="u-w-10 u-h-10 u-border-0 u-bg-transparent u-cursor-pointer" value={secondaryColor} onChange={e => setSecondaryColor(e.target.value)} />
                    <span className="u-text-xs u-font-mono">{secondaryColor}</span>
                  </div>
                </div>
              </div>
              <div className="u-mt-8 u-p-4 u-rounded-xl u-border u-border-white-5 u-bg-gradient-to-r u-from-slate-900 u-to-slate-800">
                <div className="u-flex u-items-center u-gap-3">
                  <div className="u-w-8 u-h-8 u-rounded u-shadow-lg" style={{ backgroundColor: primaryColor }} />
                  <div>
                    <div className="u-text-sm u-font-bold">Live Preview</div>
                    <div className="u-text-10px u-text-slate-400">Buttons and accents will use this color</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="setup-wizard-footer" style={{ justifyContent: 'space-between' }}>
              <button onClick={() => setCurrentStep(1)} className="setup-back-btn" disabled={loading} type="button">
                <ArrowLeft size={18} /> Back
              </button>
              <button onClick={handleStep2} className="setup-btn" disabled={loading} style={{ backgroundColor: primaryColor, color: '#fff' }}>
                {loading ? <Loader2 className="u-animate-spin" /> : <>Apply Brand <CheckCircle size={18} /></>}
              </button>
            </div>
          </motion.div>
        );

      case 3:
        const hasExistingStructure = roadmap?.depts_ready || roadmap?.forms_ready;
        
        return (
          <motion.div key="step3" className="setup-step-container" initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Library size={28} /></div>
                <h2 className="setup-wizard-title">Academic Calibration</h2>
                <p className="setup-wizard-subtitle">How should we build your school's structure? Departments, Classes, and Subjects.</p>
            </div>
            <div className="setup-wizard-body">
               {hasExistingStructure ? (
                 <div className="context-alert-box u-mb-6">
                    <CheckCircle2 className="context-alert-icon" style={{ color: 'var(--accent-emerald, #10b981)' }} size={24} />
                    <div className="context-alert-content">
                      <h4 className="context-alert-title">Existing Structure Detected</h4>
                      <p className="context-alert-desc">
                        We detected existing Departments and Classes linked to your institution. You do not need to apply a new template.
                      </p>
                      <button 
                        type="button" 
                        onClick={() => setCurrentStep(4)}
                        className="context-resume-btn u-mt-3"
                      >
                        Keep Existing Structure & Proceed <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
               ) : (
                 <>
                    <button 
                     onClick={() => handleTemplateSelection(true)}
                     className="calibration-card calibration-card-primary"
                     disabled={loading}
                    >
                      <Sparkles className="sparkle-icon-bg" size={120} />
                      <span className="card-title">Apply GES Standard Template</span>
                      <p className="card-description">
                        Recommended. Instantly creates JHS/Primary departments, Basic 1-9 forms, and all core subjects.
                      </p>
                      {loading && <Loader2 className="u-animate-spin u-absolute u-bottom-4 u-right-4 u-text-cyan-500" />}
                    </button>

                    <button 
                     onClick={() => handleTemplateSelection(false)}
                     className="calibration-card"
                     disabled={loading}
                    >
                      <span className="card-title">Manual Configuration</span>
                      <p className="card-description">
                        I will create my own custom departments and forms later.
                      </p>
                      {loading && <Loader2 className="u-animate-spin u-absolute u-bottom-4 u-right-4 u-text-slate-500" />}
                    </button>
                 </>
               )}
            </div>
            <div className="setup-wizard-footer" style={{ justifyContent: 'flex-start' }}>
              <button onClick={() => setCurrentStep(2)} className="setup-back-btn" disabled={loading} type="button">
                <ArrowLeft size={18} /> Back
              </button>
            </div>
          </motion.div>
        );

      case 4:
        return (
          <motion.div key="step4" className="setup-step-container" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Calendar size={28} /></div>
                <h2 className="setup-wizard-title">Temporal Foundation</h2>
                <p className="setup-wizard-subtitle">
                    {isConfirmingAcademic 
                        ? "Please review your institutional timeline carefully before finalization." 
                        : "Define your institutional session and operating cycle."}
                </p>
            </div>
            
            <form id="academic-form" onSubmit={handleAcademicFinish} style={{ display: 'contents' }}>
              <div className="setup-wizard-body">
                {isConfirmingAcademic ? (
                  <div className="confirmation-review-wrapper">
                      <div className="immutability-critical-alert">
                          <ShieldAlert className="u-text-red-500" size={24} />
                          <div>
                              <h4>Irreversible Core Configuration</h4>
                              <p>Once finalized, these dates are locked into the system's core governance engine. <strong>Incorrect dates will cause severe operational failures</strong> in attendance tracking, grading cycles, and financial reporting. Rectifying such errors requires a complex database restoration and <strong>will attract a significant technical support fee.</strong></p>
                          </div>
                      </div>

                      <div className="review-summary-grid">
                          <div className="summary-item">
                              <span className="summary-label">Academic Session</span>
                              <span className="summary-value">{yearLabel}</span>
                          </div>
                          <div className="summary-item">
                              <span className="summary-label">Session Duration</span>
                              <span className="summary-value u-text-cyan-400">
                                  {formatDate(yearStartsAt)} — {formatDate(yearEndedAt)}
                              </span>
                          </div>
                          <div className="summary-item">
                              <span className="summary-label">Active Term</span>
                              <span className="summary-value">{termEnum.replace('_', ' ')}</span>
                          </div>
                          <div className="summary-item">
                              <span className="summary-label">Operating Cycle</span>
                              <span className="summary-value u-text-cyan-400">
                                  {formatDate(termStartsOn)} — {formatDate(termEndsOn)}
                              </span>
                          </div>
                      </div>

                      <div className="confirmation-final-notice">
                          <label className="u-flex u-items-center u-gap-3 u-cursor-pointer">
                              <input 
                                  type="checkbox" 
                                  className="u-w-5 u-h-5 u-accent-emerald-500"
                                  checked={isVerified}
                                  onChange={(e) => setIsVerified(e.target.checked)}
                              />
                              <span className="u-text-left">
                                  I have verified these dates against our official academic calendar and understand they are irreversible.
                              </span>
                          </label>
                      </div>
                  </div>
                ) : (
                  <>
                    {/* Immutability Notice */}
                    <div className="immutability-notice-small">
                      <ShieldAlert size={14} />
                      <span>Notice: Session and term dates are permanent once set.</span>
                    </div>

                    {conflictYear && (
                      <div className="context-alert-box u-mb-6" style={{ background: 'rgba(239, 68, 68, 0.05)', borderColor: 'rgba(239, 68, 68, 0.2)' }}>
                        <ShieldAlert className="u-text-red-500" size={24} />
                        <div className="context-alert-content">
                          <h4 className="context-alert-title u-text-red-400">Institutional Lock: {conflictYear.year} is Active</h4>
                          <p className="context-alert-desc">
                            The academic year <strong>{conflictYear.year}</strong> is currently holding the system lock. You cannot activate <strong>{yearLabel}</strong> until the previous session is concluded.
                          </p>
                          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                            {zombiedTerm && (
                                <button 
                                    type="button" 
                                    onClick={handleSealZombiedTerm}
                                    disabled={loading}
                                    className="context-resume-btn"
                                    style={{ background: '#06b6d4' }}
                                >
                                    {loading ? <Loader2 className="u-animate-spin" size={12} /> : <>Seal {zombiedTerm.term} <ArrowRight size={12} /></>}
                                </button>
                            )}
                            <button 
                                type="button" 
                                onClick={handleArchiveZombiedYear}
                                disabled={loading || !!zombiedTerm}
                                className="context-resume-btn"
                                style={{ background: '#ef4444', opacity: zombiedTerm ? 0.5 : 1 }}
                                title={zombiedTerm ? "Please seal the active term first" : "Archive the entire year"}
                            >
                                {loading ? <Loader2 className="u-animate-spin" size={12} /> : <>Archive {conflictYear.year} & Release Lock <ArrowRight size={12} /></>}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Year Section */}
                    <div className="calibration-section-card">
                      <h3 className="section-card-title u-mb-4"><Calendar className="u-mr-2" size={16} style={{display:'inline'}}/> Yearly Timeline</h3>
                      <div className="u-grid u-grid-cols-1 u-gap-4 u-mb-4">
                        <div className="setup-form-group">
                          <label>Academic Session</label>
                          <select 
                            className="setup-form-control"
                            value={yearLabel}
                            onChange={(e) => {
                              const val = e.target.value;
                              setYearLabel(val);
                              let newYearStart = '';
                              let newYearEnd = '';
                              
                              const existing = availableYears.find(y => y.year === val);
                              if (existing) {
                                setSelectedYearId(existing.id);
                                if (existing.starts_at) {
                                  setYearStartsAt(existing.starts_at);
                                  newYearStart = existing.starts_at;
                                }
                                if (existing.ended_at) {
                                  setYearEndedAt(existing.ended_at);
                                  newYearEnd = existing.ended_at;
                                }
                              } else {
                                setSelectedYearId('');
                                const startY = val.split('/')[0];
                                if (startY) {
                                    newYearStart = `${startY}-09-01`;
                                    newYearEnd = `${parseInt(startY)+1}-08-31`;
                                    setYearStartsAt(newYearStart);
                                    setYearEndedAt(newYearEnd);
                                }
                              }
                              
                              // Smart update for term dates when year changes
                              if (termEnum === 'FIRST_TERM' && newYearStart) {
                                setTermStartsOn(newYearStart);
                              } else if (termEnum === 'THIRD_TERM' && newYearEnd) {
                                setTermEndsOn(newYearEnd);
                              }

                              // Auto-select first available term if current one is fulfilled
                              const newYearId = existing ? existing.id : '';
                              if (newYearId) {
                                const fulfilled = availableTerms.filter(t => t.year === newYearId).map(t => t.term);
                                if (fulfilled.includes(termEnum)) {
                                  const nextTerm = ['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM'].find(t => !fulfilled.includes(t));
                                  if (nextTerm) setTermEnum(nextTerm);
                                }
                              }
                            }}
                            required
                          >
                            <option value="">Select session...</option>
                            {decadeOptions.map(y => (
                              <option key={y} value={y} disabled={isYearExhausted(y)}>{y}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="u-grid u-grid-cols-2 u-gap-4">
                        <div className="setup-form-group">
                          <label>Starts At</label>
                          <input type="date" className="setup-form-control" value={yearStartsAt} onChange={e => setYearStartsAt(e.target.value)} required />
                        </div>
                        <div className="setup-form-group">
                          <label>Concludes At</label>
                          <input type="date" className="setup-form-control" value={yearEndedAt} onChange={e => setYearEndedAt(e.target.value)} required />
                        </div>
                      </div>
                    </div>

                    {/* Term Section */}
                    <div className="calibration-section-card u-mt-6">
                      <h3 className="section-card-title u-mb-4"><RefreshCcw className="u-mr-2" size={16} style={{display:'inline'}}/> Term Calibration</h3>
                      <div className="u-grid u-grid-cols-1 u-gap-4 u-mb-4">
                        <div className="setup-form-group">
                          <label>Active Cycle</label>
                          <select 
                            className="setup-form-control"
                            value={termEnum}
                            onChange={(e) => {
                              const selectedTerm = e.target.value;
                              setTermEnum(selectedTerm);
                              
                              // Smart date guessing for terms
                              if (selectedTerm === 'FIRST_TERM' && yearStartsAt) {
                                // First term starts on the same day as the academic year starts
                                setTermStartsOn(yearStartsAt);
                              } else if (selectedTerm === 'THIRD_TERM' && yearEndedAt) {
                                // Third term ends on the same day as the academic year ends
                                setTermEndsOn(yearEndedAt);
                              }
                            }}
                            required
                          >
                            {['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM'].map(t => (
                               <option key={t} value={t} disabled={isTermFulfilled(t)}>
                                 {t.replace('_', ' ')} {isTermFulfilled(t) ? '(Already Fulfilled)' : ''}
                               </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="u-grid u-grid-cols-2 u-gap-4">
                        <div className="setup-form-group">
                          <label>Cycle Begins</label>
                          <input type="date" className="setup-form-control" value={termStartsOn} onChange={e => setTermStartsOn(e.target.value)} required />
                        </div>
                        <div className="setup-form-group">
                          <label>Cycle Ends</label>
                          <input type="date" className="setup-form-control" value={termEndsOn} onChange={e => setTermEndsOn(e.target.value)} required />
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="setup-wizard-footer" style={{ justifyContent: 'space-between' }}>
                {isConfirmingAcademic ? (
                  <>
                    <button onClick={() => setIsConfirmingAcademic(false)} className="setup-back-btn" disabled={loading} type="button">
                      <Edit2 size={18} /> Edit Details
                    </button>
                    <button 
                      type="button"
                      onClick={() => handleAcademicFinish()} 
                      className="setup-btn" 
                      disabled={loading || !isVerified} 
                      style={{ 
                          background: isVerified ? 'var(--accent-emerald)' : 'rgba(16, 185, 129, 0.3)',
                          cursor: isVerified ? 'pointer' : 'not-allowed',
                          opacity: isVerified ? 1 : 0.7
                      }}
                    >
                      {loading ? <Loader2 className="u-animate-spin" /> : <>Double Confirm & Finalize <ArrowRight size={18} /></>}
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => setCurrentStep(3)} className="setup-back-btn" disabled={loading} type="button">
                      <ArrowLeft size={18} /> Back
                    </button>
                    <button type="submit" className="setup-btn" disabled={loading}>
                      {loading ? <Loader2 className="u-animate-spin" /> : <>Finalize Foundation <ArrowRight size={18} /></>}
                    </button>
                  </>
                )}
              </div>
            </form>
          </motion.div>
        );

      case 5:
        return (
          <motion.div key="step5" className="setup-step-container" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
             <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><RefreshCcw size={28} /></div>
                <h2 className="setup-wizard-title">Faculty Synchronization</h2>
                <p className="setup-wizard-subtitle">Preserve your institutional setup and "remember" previous configurations.</p>
            </div>
            <div className="setup-wizard-body">
               <div className="sync-choice-grid">
                  <button onClick={() => handleSync(true)} className="sync-card sync-card-primary" disabled={loading}>
                     <div className="sync-icon-box"><RefreshCcw size={32} /></div>
                     <h3 className="sync-title">Synchronize Last Session</h3>
                     <p className="sync-desc">Clones all teacher-subject and class assignments from the previous term to the active one.</p>
                     {loading && <Loader2 className="u-animate-spin u-mt-4" />}
                  </button>
                  <button onClick={() => handleSync(false)} className="sync-card" disabled={loading}>
                     <h3 className="sync-title">Start Fresh</h3>
                     <p className="sync-desc">I will manually re-assign teachers and subjects for this new cycle.</p>
                  </button>
               </div>
            </div>
            <div className="setup-wizard-footer" style={{ justifyContent: 'flex-start' }}>
               <button onClick={() => setCurrentStep(4)} className="setup-back-btn" disabled={loading} type="button">
                 <ArrowLeft size={18} /> Back
               </button>
            </div>
          </motion.div>
        );

      case 6:
        return (
          <motion.div 
            key="step6" 
            initial={{ opacity: 0, scale: 0.9 }} 
            animate={{ opacity: 1, scale: 1 }}
            className="genesis-success-container"
          >
            <div className="genesis-glow-ring">
                <div className="glow-inner"></div>
                <CheckCircle2 size={64} className="genesis-success-icon" />
            </div>
            
            <h1 className="genesis-title">Institutional Genesis</h1>
            <p className="genesis-subtitle">
                Calibration complete. Your school's digital framework is now live and your settings have been preserved.
            </p>

            <div className="u-flex u-flex-col u-gap-3 u-w-full u-max-w-xs u-mx-auto">
              <button onClick={handleFinalize} className="genesis-launch-btn">
                  <span>Enter Command Center</span>
                  <ArrowRight size={20} className="launch-arrow" />
              </button>
            </div>
          </motion.div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="setup-wizard-overlay">
      <div className="setup-wizard-modal">
        {/* Processing Overlay */}
        <AnimatePresence>
          {loading && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="setup-processing-overlay"
            >
              <div className="processing-loader-box">
                 <div className="processing-loader-ring"></div>
                 <Loader2 className="u-animate-spin u-text-cyan-500" size={32} />
              </div>
              <div className="processing-text-box">
                 <h3 className="processing-title">
                    {currentStep === 1 ? 'Saving Identity' : 
                     currentStep === 2 ? 'Applying Brand' :
                     currentStep === 3 ? 'Deploying Template' :
                     currentStep === 4 ? 'Finalizing Timeline' :
                     currentStep === 5 ? 'Synchronizing Data' : 'Completing Setup'}
                 </h3>
                 <p className="processing-desc">
                    {currentStep === 3 ? 'Building school structure, departments, and subjects...' :
                     currentStep === 4 ? 'Establishing institutional operating cycles and permanent records...' :
                     'Please wait while we optimize your institutional framework...'}
                 </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="setup-wizard-status-header">
            <div className="status-badge">
                <div className="status-dot"></div>
                <span className="status-text">Calibration In Progress</span>
            </div>
            <div className="phase-badge">
                Phase {currentStep} <span style={{ opacity: 0.5, margin: '0 4px' }}>/</span> 06
            </div>
        </div>
        <div className="setup-wizard-alert-container">
          <AnimatePresence>
            {success && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="success-alert">
                <CheckCircle2 size={14} className="u-flex-shrink-0" />
                <span>{success}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Error Side Drawer */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ x: -400, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -400, opacity: 0 }}
              transition={{ type: 'spring', damping: 20, stiffness: 100 }}
              className="error-side-drawer"
            >
              <div className="error-drawer-header">
                <div className="u-flex u-items-center u-gap-2">
                  <AlertCircle size={14} />
                  <span>Validation Error</span>
                </div>
                <button onClick={() => setError('')} className="u-hover-opacity-100 u-opacity-60">
                  <X size={14} />
                </button>
              </div>
              
              <div className="error-drawer-content">
                <div className="u-font-bold u-mb-1 u-text-xs u-text-red-400">
                  {error.code ? error.code.replace(/_/g, ' ') : 'CRITICAL STOP'}
                </div>
                {typeof error === 'string' ? error : (
                  error.message || (typeof error === 'object' ? (
                    Object.entries(error).map(([key, val]) => {
                      const field = key !== 'detail' && key !== 'non_field_errors' ? `${key.replace(/_/g, ' ')}: ` : '';
                      const msg = Array.isArray(val) ? val[0] : val;
                      return `${field}${msg}`;
                    }).join(' | ') || 'Unknown Error'
                  ) : 'Unknown Error')
                )}
              </div>

              {error.technical_details && (
                <div className="error-drawer-technical">
                  {error.technical_details}
                </div>
              )}

              <button onClick={() => setError('')} className="error-drawer-close">
                Dismiss & Re-verify
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence mode="wait">
          {renderStep()}
        </AnimatePresence>
        <div className="u-pb-8 u-px-10">
          <div className="setup-progress">
            {[1, 2, 3, 4, 5].map(step => (
                <div 
                    key={step} 
                    className={`setup-dot ${currentStep === step ? 'active' : ''} ${currentStep > step ? 'completed' : ''}`} 
                    style={currentStep >= step ? { backgroundColor: primaryColor } : {}}
                />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
