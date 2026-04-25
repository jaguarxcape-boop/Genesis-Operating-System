import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, 
  Palette, 
  Library, 
  Calendar, 
  CheckCircle, 
  CheckCircle2,
  Upload, 
  ArrowRight, 
  Loader2, 
  Sparkles,
  School as SchoolIcon,
  AlertCircle,
  X 
} from 'lucide-react';
import { updateInstitutionalIdentity, applyAcademicTemplate, bypassOnboarding } from '../../api/admin/onboarding';
import { createYear, createTerm } from '../../api/admin/academics';
import { useAuthStore } from '../../store/authStore';
import './SetupWizard.css';

export default function SetupWizard({ onComplete }) {
  const { schoolDetails, temporalDetails, checkOnboardingStatus } = useAuthStore();
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Clear alerts on step change
  React.useEffect(() => {
    setError('');
    setSuccess('');
  }, [currentStep]);
  
  // Step 1: Identity
  const [motto, setMotto] = useState(schoolDetails?.motto || '');
  const [tagline, setTagline] = useState(schoolDetails?.tagline || '');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(schoolDetails?.logo || null);
  const fileInputRef = useRef(null);

  // Step 2: Branding
  const [primaryColor, setPrimaryColor] = useState(schoolDetails?.primary_color || '#06b6d4');
  const [secondaryColor, setSecondaryColor] = useState(schoolDetails?.secondary_color || '#0f172a');

  // Step 4: Academic Foundation
  const [yearLabel, setYearLabel] = useState(temporalDetails?.year_label || '');
  const [startDate, setStartDate] = useState(temporalDetails?.year_start || '');
  const [yearId, setYearId] = useState(temporalDetails?.year_id || null);
  const [termLabel, setTermLabel] = useState(temporalDetails?.term_enum || 'FIRST_TERM');
  const [termEndsOn, setTermEndsOn] = useState(temporalDetails?.term_end || '');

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
      if (logoFile) formData.append('logo', logoFile);
      
      await updateInstitutionalIdentity(formData);
      setSuccess('Institutional identity verified.');
      setTimeout(() => setCurrentStep(2), 800);
    } catch (err) {
      setError(err.message);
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
      setError(err.message);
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
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAcademicFinish = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      // Create Year
      const year = await createYear({
        year: yearLabel,
        starts_at: startDate,
        year_status: 'ACTIVE',
        is_active: true
      });
      
      // Create Term
      await createTerm({
        year: year.id,
        term: termLabel,
        starts_on: startDate,
        ends_on: termEndsOn,
        is_active: true,
        term_status: 'ACTIVE'
      });

      setSuccess('Academic foundation established.');
      setTimeout(() => setCurrentStep(5), 800);
    } catch (err) {
      if (err.message && (err.message.includes('already exists') || err.message.includes('exists'))) {
        setSuccess('Existing academic records detected. Finalizing calibration...');
        setTimeout(handleBypass, 1500);
      } else {
        setError(err.message);
      }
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
    try {
      await bypassOnboarding();
      await checkOnboardingStatus();
      onComplete();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <motion.div key="step1" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }}>
            <div className="setup-wizard-header">
              <div className="setup-wizard-icon"><Building2 size={32} /></div>
              <h2 className="setup-wizard-title">Institutional Identity</h2>
              <p className="setup-wizard-subtitle">First, let's establish your school's official presence. A logo and motto are required.</p>
            </div>
            <form onSubmit={handleStep1}>
              <div className="setup-wizard-body">
                
                {temporalDetails?.year_label && (
                  <div className="u-bg-cyan-500-10 u-border u-border-cyan-500-20 u-rounded-xl u-p-4 u-mb-6 u-flex u-items-start u-gap-4">
                    <Sparkles className="u-text-cyan-400 u-mt-1 u-flex-shrink-0" size={24} />
                    <div className="u-flex-1">
                      <h4 className="u-text-sm u-font-bold u-text-cyan-400 u-mb-1">Existing Academic Context Detected</h4>
                      <p className="u-text-xs u-text-text-muted u-mb-3 u-leading-relaxed">
                        We found active academic records for <strong>{temporalDetails.year_label}</strong>. You can bypass this wizard and resume command center operations immediately.
                      </p>
                      <button 
                        type="button" 
                        onClick={handleBypass}
                        disabled={loading}
                        className="u-text-10px u-uppercase u-tracking-widest u-font-bold u-px-3 u-py-1-5 u-rounded-lg u-bg-cyan-500 u-text-white u-hover-bg-cyan-600 u-transition-colors u-flex u-items-center u-gap-2"
                      >
                        {loading ? <Loader2 className="u-animate-spin" size={12} /> : <>Resume Control <ArrowRight size={12} /></>}
                      </button>
                    </div>
                  </div>
                )}
                <div className="u-flex u-flex-col u-items-center u-mb-6">
                  <div 
                    style={{ width: '120px', height: '120px', flexShrink: 0 }}
                    className="u-rounded-xl u-border-2 u-border-dashed u-border-slate-700 u-flex u-items-center u-justify-center u-cursor-pointer u-overflow-hidden u-group u-hover-border-cyan-500 u-transition-colors u-bg-slate-800-50"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {logoPreview ? (
                      <img src={logoPreview} alt="Preview" style={{ width: '120px', height: '120px', objectFit: 'contain', padding: '8px' }} />
                    ) : (
                      <Upload className="u-text-slate-500 u-group-hover-text-cyan-500" size={28} />
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" u-hidden accept="image/*" onChange={handleLogoChange} />
                  <span className="u-text-xs u-text-slate-400 u-mt-2">Upload School Logo *</span>
                </div>
                <div className="setup-form-group">
                  <label>School Motto</label>
                  <input type="text" className="setup-form-control" value={motto} onChange={e => setMotto(e.target.value)} placeholder="e.g. Knowledge is Power" required />
                </div>
                <div className="setup-form-group">
                  <label>School Mission Statement (Optional)</label>
                  <input type="text" className="setup-form-control" value={tagline} onChange={e => setTagline(e.target.value)} placeholder="e.g. Nurturing excellence, building tomorrow's leaders" />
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
          <motion.div key="step2" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Palette size={32} /></div>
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
            <div className="setup-wizard-footer">
              <button onClick={handleStep2} className="setup-btn" disabled={loading} style={{ backgroundColor: primaryColor, color: '#fff' }}>
                {loading ? <Loader2 className="u-animate-spin" /> : <>Apply Brand <CheckCircle size={18} /></>}
              </button>
            </div>
          </motion.div>
        );

      case 3:
        return (
          <motion.div key="step3" initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Library size={32} /></div>
                <h2 className="setup-wizard-title">Academic Calibration</h2>
                <p className="setup-wizard-subtitle">How should we build your school's structure? Departments, Classes, and Subjects.</p>
            </div>
            <div className="setup-wizard-body">
               <button 
                onClick={() => handleTemplateSelection(true)}
                className="calibration-card calibration-card-primary"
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
               >
                 <span className="card-title">Manual Configuration</span>
                 <p className="card-description">
                   I will create my own custom departments and forms later.
                 </p>
               </button>
            </div>
          </motion.div>
        );

      case 4:
        return (
          <motion.div key="step4" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
            <div className="setup-wizard-header">
                <div className="setup-wizard-icon"><Calendar size={32} /></div>
                <h2 className="setup-wizard-title">Temporal Foundation</h2>
                <p className="setup-wizard-subtitle">Last step. Define your current active academic year and term.</p>
            </div>
            <form onSubmit={handleAcademicFinish}>
              <div className="setup-wizard-body">
                {temporalDetails?.year_label && (
                  <div className="u-bg-cyan-500-10 u-border u-border-cyan-500-20 u-rounded-xl u-p-4 u-mb-6 u-flex u-items-start u-gap-4 u-text-left">
                    <Sparkles className="u-text-cyan-400 u-mt-1 u-flex-shrink-0" size={24} />
                    <div className="u-flex-1">
                      <h4 className="u-text-sm u-font-bold u-text-cyan-400 u-mb-1">Active Year Detected</h4>
                      <p className="u-text-xs u-text-slate-400 u-mb-3 u-leading-relaxed">
                        We detected an active academic year (<strong>{temporalDetails.year_label}</strong>). You can bypass manual configuration and enter the dashboard immediately.
                      </p>
                      <button 
                        type="button" 
                        onClick={handleBypass}
                        disabled={loading}
                        className="u-text-10px u-uppercase u-tracking-widest u-font-bold u-px-3 u-py-1-5 u-rounded-lg u-bg-cyan-500 u-text-white u-hover-bg-cyan-600 u-transition-colors u-flex u-items-center u-gap-2"
                      >
                        {loading ? <Loader2 className="u-animate-spin" size={12} /> : <>Resume Institutional Control <ArrowRight size={12} /></>}
                      </button>
                    </div>
                  </div>
                )}
                <div className="u-grid u-grid-cols-2 u-gap-4">
                  <div className="setup-form-group">
                    <label>Academic Year</label>
                    <input type="text" className="setup-form-control" placeholder="2025/2026" value={yearLabel} onChange={e => setYearLabel(e.target.value)} required />
                  </div>
                  <div className="setup-form-group">
                    <label>Start Date</label>
                    <input type="date" className="setup-form-control" value={startDate} onChange={e => setStartDate(e.target.value)} required />
                  </div>
                </div>
                <div className="setup-form-group">
                  <label>Current Term</label>
                  <select className="setup-form-control" value={termLabel} onChange={e => setTermLabel(e.target.value)}>
                    <option value="FIRST_TERM">First Term</option>
                    <option value="SECOND_TERM">Second Term</option>
                    <option value="THIRD_TERM">Third Term</option>
                  </select>
                </div>
                <div className="setup-form-group">
                  <label>Expected Term End Date</label>
                  <input type="date" className="setup-form-control" value={termEndsOn} onChange={e => setTermEndsOn(e.target.value)} required />
                </div>
              </div>
              <div className="setup-wizard-footer">
                <button type="submit" className="setup-btn" disabled={loading}>
                  {loading ? <Loader2 className="u-animate-spin" /> : <>Finalize Calibration <ArrowRight size={18} /></>}
                </button>
              </div>
            </form>
          </motion.div>
        );

      case 5:
        return (
          <motion.div 
            key="step5" 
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
                Calibration complete. Your school's digital framework is now live and fully secured.
            </p>

            <button onClick={handleFinalize} className="genesis-launch-btn">
                <span>Enter Command Center</span>
                <ArrowRight size={20} className="launch-arrow" />
            </button>
          </motion.div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="setup-wizard-overlay">
      <div className="setup-wizard-modal">
        <div className="setup-wizard-status-header">
            <div className="status-badge">
                <div className="status-dot"></div>
                <span className="status-text">Calibration In Progress</span>
            </div>
            <div className="phase-badge">
                Phase {currentStep} <span style={{ opacity: 0.5, margin: '0 4px' }}>/</span> 05
            </div>
        </div>
        <div className="setup-wizard-alert-container">
          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="error-alert">
                <AlertCircle size={14} className="u-flex-shrink-0" />
                <span>{error}</span>
                <button onClick={() => setError('')} className="u-ml-auto u-hover-opacity-100 u-opacity-60">
                  <X size={14} />
                </button>
              </motion.div>
            )}
            {success && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="success-alert">
                <CheckCircle2 size={14} className="u-flex-shrink-0" />
                <span>{success}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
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
