import React, { useState, useEffect, useRef } from 'react';
import { 
  Building2, 
  Camera, 
  Upload, 
  Palette, 
  Phone, 
  Mail, 
  MapPin, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  Globe, 
  RefreshCw, 
  FileText, 
  ShieldCheck, 
  Eye,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { updateInstitutionalIdentity } from '../../api/admin/onboarding';
import { useAuthStore } from '../../store/authStore';
import useTenantStore from '../../store/tenantStore';
import { useTitle } from '../../hooks/useTitle';
import './InstitutionalProfile.css';

export default function InstitutionalProfile() {
  useTitle('Institutional Profile & School Settings');

  const { schoolDetails, checkOnboardingStatus } = useAuthStore();
  const { 
    schoolName: tenantSchoolName, 
    subdomain, 
    logoUrl: tenantLogoUrl,
    primaryColor: tenantPrimaryColor,
    motto: tenantMotto,
    address: tenantAddress,
    phone: tenantPhone,
    email: tenantEmail,
    hydrateTenant
  } = useTenantStore();

  const [activeTab, setActiveTab] = useState('identity');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    motto: '',
    tagline: '',
    phone_number: '',
    contact_email: '',
    address: '',
    primary_color: '#06b6d4',
    secondary_color: '#0f172a',
  });

  const [logoPreview, setLogoPreview] = useState(null);
  const [selectedLogoFile, setSelectedLogoFile] = useState(null);
  const fileInputRef = useRef(null);

  // Initialize fields from authStore or tenantStore
  useEffect(() => {
    const initialName = schoolDetails?.name || tenantSchoolName || '';
    const initialMotto = schoolDetails?.motto || tenantMotto || '';
    const initialTagline = schoolDetails?.tagline || '';
    const initialPhone = schoolDetails?.phone_number || tenantPhone || '';
    const initialEmail = schoolDetails?.contact_email || tenantEmail || '';
    const initialAddress = schoolDetails?.address || tenantAddress || '';
    const initialPrimaryColor = schoolDetails?.primary_color || tenantPrimaryColor || '#06b6d4';
    const initialSecondaryColor = schoolDetails?.secondary_color || '#0f172a';
    const initialLogo = schoolDetails?.logo || tenantLogoUrl || null;

    setFormData({
      name: initialName,
      motto: initialMotto,
      tagline: initialTagline,
      phone_number: initialPhone,
      contact_email: initialEmail,
      address: initialAddress,
      primary_color: initialPrimaryColor,
      secondary_color: initialSecondaryColor,
    });
    setLogoPreview(initialLogo);
  }, [schoolDetails, tenantSchoolName, tenantLogoUrl, tenantMotto, tenantAddress, tenantPhone, tenantEmail, tenantPrimaryColor]);

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  const handleLogoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (under 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Selected image is too large. Please choose a file smaller than 5MB.');
      return;
    }

    // Validate image format
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file (PNG, JPG, SVG, or WebP).');
      return;
    }

    setSelectedLogoFile(file);
    const objectUrl = URL.createObjectURL(file);
    setLogoPreview(objectUrl);
    setError('');
  };

  const handleRemovePendingLogo = () => {
    setSelectedLogoFile(null);
    setLogoPreview(schoolDetails?.logo || tenantLogoUrl || null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = new FormData();
      payload.append('name', formData.name.trim());
      payload.append('motto', formData.motto.trim());
      payload.append('tagline', formData.tagline.trim());
      payload.append('phone_number', formData.phone_number.trim());
      payload.append('contact_email', formData.contact_email.trim());
      payload.append('address', formData.address.trim());
      payload.append('primary_color', formData.primary_color);
      payload.append('secondary_color', formData.secondary_color);

      if (selectedLogoFile) {
        payload.append('logo', selectedLogoFile);
      }

      const res = await updateInstitutionalIdentity(payload);

      if (res?.success) {
        setSuccess('Institutional profile and school settings updated successfully!');
        
        // Live state update across stores so UI updates immediately
        const updatedDetails = res.school_details || {};
        useTenantStore.setState({
          schoolName: updatedDetails.name || formData.name,
          logoUrl: updatedDetails.logo || logoPreview,
          primaryColor: updatedDetails.primary_color || formData.primary_color,
          motto: updatedDetails.motto || formData.motto,
          address: updatedDetails.address || formData.address,
          phone: updatedDetails.phone_number || formData.phone_number,
          email: updatedDetails.contact_email || formData.contact_email,
        });

        // Sync auth store
        if (checkOnboardingStatus) {
          await checkOnboardingStatus();
        }

        setSelectedLogoFile(null);
        setTimeout(() => setSuccess(''), 5000);
      } else {
        setError(res?.detail || 'Failed to save school settings. Please verify inputs.');
      }
    } catch (err) {
      console.error('Error updating institutional identity:', err);
      setError(err?.data?.detail || err?.message || 'A network error occurred while updating settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inst-profile-container">
      {/* Header Section */}
      <div className="inst-header-section">
        <div className="inst-identity-brief">
          <div className="inst-logo-wrapper">
            <div 
              className="inst-logo-ring"
              style={{ borderColor: formData.primary_color }}
            />
            <div className="inst-logo-main">
              {logoPreview ? (
                <img src={logoPreview} alt={`${formData.name || 'School'} Crest`} />
              ) : (
                <Building2 size={44} className="u-text-muted" />
              )}
            </div>
            <button 
              type="button" 
              className="inst-logo-upload-trigger"
              onClick={() => fileInputRef.current?.click()}
              title="Upload New School Crest"
              aria-label="Upload New School Crest"
            >
              <Camera size={16} />
            </button>
            <input 
              ref={fileInputRef}
              type="file" 
              accept="image/png, image/jpeg, image/webp, image/svg+xml"
              onChange={handleLogoSelect}
              style={{ display: 'none' }}
            />
          </div>

          <div className="inst-header-text">
            <div className="inst-title-row">
              <h1 className="inst-school-name">{formData.name || 'Your School'}</h1>
              {subdomain && (
                <span className="inst-subdomain-pill">
                  <Globe size={13} />
                  {subdomain}.genesisos.com
                </span>
              )}
            </div>
            <p className="inst-school-motto">
              {formData.motto ? `"${formData.motto}"` : 'Official Institutional Identity & System Settings'}
            </p>
          </div>
        </div>

        <div className="inst-header-actions">
          <PremiumButton
            type="button"
            variant="primary"
            icon={Save}
            loading={saving}
            onClick={handleSubmit}
          >
            Save Changes
          </PremiumButton>
        </div>
      </div>

      {/* Alerts */}
      <AnimatePresence>
        {success && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, y: -10 }}
            className="inst-alert inst-alert-success"
          >
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </motion.div>
        )}
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, y: -10 }}
            className="inst-alert inst-alert-error"
          >
            <AlertCircle size={18} />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation Tabs */}
      <div className="inst-nav-tabs">
        <button
          type="button"
          className={`inst-tab-button ${activeTab === 'identity' ? 'active' : ''}`}
          onClick={() => setActiveTab('identity')}
        >
          <Building2 size={18} />
          <span>Identity & Crest</span>
        </button>
        <button
          type="button"
          className={`inst-tab-button ${activeTab === 'contact' ? 'active' : ''}`}
          onClick={() => setActiveTab('contact')}
        >
          <Phone size={18} />
          <span>Contact & Campus</span>
        </button>
        <button
          type="button"
          className={`inst-tab-button ${activeTab === 'branding' ? 'active' : ''}`}
          onClick={() => setActiveTab('branding')}
        >
          <Palette size={18} />
          <span>Theme & Colors</span>
        </button>
      </div>

      {/* Tab Panels */}
      <form onSubmit={handleSubmit} className="inst-form-body">
        {activeTab === 'identity' && (
          <motion.div 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="inst-tab-panel"
          >
            <GlassCard className="inst-card">
              <div className="inst-card-header">
                <div className="inst-card-title">
                  <Building2 size={20} className="u-text-primary-accent" />
                  <h2>School Crest & Core Identity</h2>
                </div>
                <p className="inst-card-subtitle">
                  This information appears on student report cards, invoices, receipts, and portal banners.
                </p>
              </div>

              {/* Logo Upload Card Section */}
              <div className="inst-logo-field-section">
                <div className="inst-logo-preview-box">
                  {logoPreview ? (
                    <img src={logoPreview} alt="School crest preview" className="inst-crest-img" />
                  ) : (
                    <Building2 size={40} className="u-text-muted" />
                  )}
                </div>
                <div className="inst-logo-field-details">
                  <label className="inst-field-label">Official School Crest / Logo</label>
                  <p className="inst-field-hint">
                    Upload a high-resolution PNG, SVG, or JPG image. Square dimensions with transparent backgrounds look best. Max file size: 5MB.
                  </p>
                  <div className="inst-logo-button-row">
                    <button 
                      type="button" 
                      className="inst-btn-secondary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={16} />
                      Choose Image File
                    </button>
                    {selectedLogoFile && (
                      <button 
                        type="button" 
                        className="inst-btn-ghost-danger"
                        onClick={handleRemovePendingLogo}
                      >
                        <Trash2 size={16} />
                        Undo Selection
                      </button>
                    )}
                  </div>
                  {selectedLogoFile && (
                    <span className="inst-pending-file-pill">
                      Selected: {selectedLogoFile.name} ({(selectedLogoFile.size / 1024).toFixed(1)} KB)
                    </span>
                  )}
                </div>
              </div>

              <div className="inst-form-grid">
                <div className="inst-form-group full-width">
                  <label className="inst-field-label">
                    Official School Name <span className="required">*</span>
                  </label>
                  <input 
                    type="text" 
                    className="inst-input"
                    value={formData.name}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                    placeholder="e.g. Achimota Basic School"
                    required
                  />
                  <span className="inst-input-subhint">The formal legal name printed on transcripts and official reports.</span>
                </div>

                <div className="inst-form-group">
                  <label className="inst-field-label">
                    School Motto / Mission Statement <span className="required">*</span>
                  </label>
                  <input 
                    type="text" 
                    className="inst-input"
                    value={formData.motto}
                    onChange={(e) => handleInputChange('motto', e.target.value)}
                    placeholder="e.g. Excellence Through Diligence"
                    required
                  />
                  <span className="inst-input-subhint">Appears under the school name on student term report cards.</span>
                </div>

                <div className="inst-form-group">
                  <label className="inst-field-label">School Tagline / Slogan</label>
                  <input 
                    type="text" 
                    className="inst-input"
                    value={formData.tagline}
                    onChange={(e) => handleInputChange('tagline', e.target.value)}
                    placeholder="e.g. Nurturing Future Leaders"
                  />
                  <span className="inst-input-subhint">Short optional slogan displayed on portal landing displays.</span>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}

        {activeTab === 'contact' && (
          <motion.div 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="inst-tab-panel"
          >
            <GlassCard className="inst-card">
              <div className="inst-card-header">
                <div className="inst-card-title">
                  <MapPin size={20} className="u-text-accent-gold" />
                  <h2>Contact Information & Campus Address</h2>
                </div>
                <p className="inst-card-subtitle">
                  Ensure these details are accurate so parents and guardians can easily reach the administration.
                </p>
              </div>

              <div className="inst-form-grid">
                <div className="inst-form-group">
                  <label className="inst-field-label">
                    <Phone size={15} /> Official Phone Number
                  </label>
                  <input 
                    type="tel" 
                    className="inst-input"
                    value={formData.phone_number}
                    onChange={(e) => handleInputChange('phone_number', e.target.value)}
                    placeholder="e.g. +233 24 000 0000 / 030 200 0000"
                  />
                  <span className="inst-input-subhint">Main school reception or administrative phone line.</span>
                </div>

                <div className="inst-form-group">
                  <label className="inst-field-label">
                    <Mail size={15} /> Official Contact Email
                  </label>
                  <input 
                    type="email" 
                    className="inst-input"
                    value={formData.contact_email}
                    onChange={(e) => handleInputChange('contact_email', e.target.value)}
                    placeholder="e.g. info@yourschool.edu.gh"
                  />
                  <span className="inst-input-subhint">Used for official communications and notification footers.</span>
                </div>

                <div className="inst-form-group full-width">
                  <label className="inst-field-label">
                    <MapPin size={15} /> Physical Campus Address & Postal Box
                  </label>
                  <textarea 
                    rows={3}
                    className="inst-textarea"
                    value={formData.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    placeholder="e.g. P.O. Box 123, Ring Road Central, Accra, Ghana"
                  />
                  <span className="inst-input-subhint">Printed at the header of official student bills and report sheets.</span>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}

        {activeTab === 'branding' && (
          <motion.div 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="inst-tab-panel"
          >
            <GlassCard className="inst-card">
              <div className="inst-card-header">
                <div className="inst-card-title">
                  <Palette size={20} className="u-text-primary-accent" />
                  <h2>Visual Branding & Portal Colors</h2>
                </div>
                <p className="inst-card-subtitle">
                  Personalize the accent colors used throughout your school's Genesis OS portal and documents.
                </p>
              </div>

              <div className="inst-color-pickers-grid">
                {/* Primary Color */}
                <div className="inst-color-item">
                  <label className="inst-field-label">Primary Brand Color</label>
                  <p className="inst-field-hint">Used for primary action buttons, active navigation items, and crest highlights.</p>
                  <div className="inst-color-input-wrapper">
                    <input 
                      type="color" 
                      className="inst-color-picker"
                      value={formData.primary_color || '#06b6d4'}
                      onChange={(e) => handleInputChange('primary_color', e.target.value)}
                    />
                    <input 
                      type="text" 
                      className="inst-color-hex"
                      value={formData.primary_color}
                      onChange={(e) => handleInputChange('primary_color', e.target.value)}
                      placeholder="#06b6d4"
                      maxLength={7}
                    />
                  </div>
                </div>

                {/* Secondary Color */}
                <div className="inst-color-item">
                  <label className="inst-field-label">Secondary / Deep Theme Color</label>
                  <p className="inst-field-hint">Used for backgrounds, subtle badges, and contrasting dark accents.</p>
                  <div className="inst-color-input-wrapper">
                    <input 
                      type="color" 
                      className="inst-color-picker"
                      value={formData.secondary_color || '#0f172a'}
                      onChange={(e) => handleInputChange('secondary_color', e.target.value)}
                    />
                    <input 
                      type="text" 
                      className="inst-color-hex"
                      value={formData.secondary_color}
                      onChange={(e) => handleInputChange('secondary_color', e.target.value)}
                      placeholder="#0f172a"
                      maxLength={7}
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="inst-preview-section">
                <div className="inst-preview-header">
                  <Eye size={16} />
                  <span>Live Branding Preview</span>
                </div>
                <div 
                  className="inst-preview-card"
                  style={{
                    borderTop: `4px solid ${formData.primary_color}`,
                    background: `linear-gradient(135deg, ${formData.secondary_color}dd 0%, rgba(15, 23, 42, 0.95) 100%)`
                  }}
                >
                  <div className="inst-preview-crest">
                    {logoPreview ? (
                      <img src={logoPreview} alt="School Crest Preview" />
                    ) : (
                      <Building2 size={36} style={{ color: formData.primary_color }} />
                    )}
                  </div>
                  <div className="inst-preview-content">
                    <span className="inst-preview-badge" style={{ backgroundColor: `${formData.primary_color}22`, color: formData.primary_color, borderColor: `${formData.primary_color}44` }}>
                      Verified Ghanaian Institution
                    </span>
                    <h3 className="inst-preview-school-name">{formData.name || 'Sample School Name'}</h3>
                    <p className="inst-preview-motto">{formData.motto || 'Excellence, Character & Service'}</p>
                    <div className="inst-preview-meta">
                      {formData.phone_number && <span>📞 {formData.phone_number}</span>}
                      {formData.contact_email && <span>✉️ {formData.contact_email}</span>}
                      {formData.address && <span>📍 {formData.address}</span>}
                    </div>
                  </div>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}

        {/* Floating / Sticky Save Footer */}
        <div className="inst-footer-save-bar">
          <div className="inst-footer-save-text">
            <ShieldCheck size={18} className="u-text-accent-emerald" />
            <span>Changes take effect immediately across all student and staff portals.</span>
          </div>
          <div className="inst-footer-actions">
            <PremiumButton
              type="submit"
              variant="primary"
              icon={Save}
              loading={saving}
            >
              Save Changes
            </PremiumButton>
          </div>
        </div>
      </form>
    </div>
  );
}