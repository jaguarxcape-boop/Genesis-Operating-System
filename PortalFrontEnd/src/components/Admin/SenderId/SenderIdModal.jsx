import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageSquare, ShieldCheck, Clock, CheckCircle2, AlertCircle,
  FileText, Upload, X, ArrowRight, Loader2, Smartphone, Building
} from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import { useAuthStore } from '../../../store/authStore';
import './SenderIdModal.css';

const COMMON_PURPOSES = [
  'Student Attendance & Late Alerts',
  'Terminal Report Cards & Results',
  'School Fee Notices & Reminders',
  'Urgent PTA & Emergency Announcements'
];

export default function SenderIdModal({ isOpen, onClose, currentSenderId, latestRequest, onStatusUpdated }) {
  const { accessToken } = useAuthStore();
  const fileInputRef = useRef(null);

  // Status fetch
  const [internalStatus, setInternalStatus] = useState(null);

  const fetchStatus = async () => {
    if (!accessToken) return;
    try {
      const res = await fetch(`${API_BASE_URL}/communications/sender-id/status/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setInternalStatus(data);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
    }
  }, [isOpen, accessToken]);

  const effectiveLatestRequest = internalStatus !== null ? internalStatus.latest_request : latestRequest;
  const effectiveSenderId = (internalStatus && internalStatus.current_sender_id) || currentSenderId || 'GenesisOs';

  // Form State
  const [senderIdInput, setSenderIdInput] = useState('');
  const [orgName, setOrgName] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState(['Student Attendance & Late Alerts', 'Terminal Report Cards & Results']);
  const [customPurpose, setCustomPurpose] = useState('');
  const [documentFile, setDocumentFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Determine active view: 'FORM' or 'STATUS'
  const hasActiveRequest = effectiveLatestRequest && ['PENDING', 'SUBMITTED_TO_TELCO'].includes(effectiveLatestRequest.status);
  const [activeTab, setActiveTab] = useState(hasActiveRequest ? 'STATUS' : 'FORM');

  useEffect(() => {
    if (hasActiveRequest) {
      setActiveTab('STATUS');
    } else {
      setActiveTab('FORM');
    }
  }, [hasActiveRequest, effectiveLatestRequest]);

  if (!isOpen) return null;

  const handleSenderIdChange = (e) => {
    // Sanitize: uppercase, only letters, numbers, hyphens, underscores, dots, max 11 chars
    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9.\-_]/g, '').slice(0, 11);
    setSenderIdInput(val);
  };

  const togglePurpose = (p) => {
    setSelectedPurposes(prev =>
      prev.includes(p) ? prev.filter(item => item !== p) : [...prev, p]
    );
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage('File exceeds maximum size of 5MB.');
        return;
      }
      setDocumentFile(file);
      setErrorMessage(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!senderIdInput.trim() || senderIdInput.trim().length < 3) {
      setErrorMessage('Please provide a valid Sender ID (between 3 and 11 characters).');
      return;
    }

    const allPurposes = [...selectedPurposes];
    if (customPurpose.trim()) allPurposes.push(customPurpose.trim());
    if (allPurposes.length === 0) {
      setErrorMessage('Please select or specify at least one notification use case.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const formData = new FormData();
    formData.append('requested_sender_id', senderIdInput.trim());
    if (orgName.trim()) {
      formData.append('organization_name', orgName.trim());
    }
    formData.append('purpose', allPurposes.join(', '));
    if (documentFile) {
      formData.append('supporting_document', documentFile);
    }

    try {
      const res = await fetch(`${API_BASE_URL}/communications/sender-id/request/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`
        },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit Sender ID application.');
      }

      setSuccessMessage('Your application has been received by Genesis OS! We will submit it to telecom carriers on your behalf.');
      await fetchStatus();
      onStatusUpdated?.();
      setActiveTab('STATUS');
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Preview display
  const previewSender = senderIdInput.trim() || effectiveSenderId || 'GenesisOs';

  return createPortal(
    <div className="senderid-modal-overlay" onClick={onClose}>
      <div className="senderid-modal-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="senderid-modal-header">
          <div className="senderid-header-title-box">
            <div className="senderid-header-icon">
              <MessageSquare size={20} />
            </div>
            <div>
              <h3 className="senderid-header-title">Custom SMS Sender ID</h3>
              <p className="senderid-header-subtitle">
                {activeTab === 'FORM'
                  ? 'Request a branded sender name for your school (MTN, Telecel, AT Ghana)'
                  : 'Track your Sender ID application with Genesis OS'}
              </p>
            </div>
          </div>
          <button className="senderid-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Advisory banner */}
        <div className="senderid-advisory-box">
          <ShieldCheck size={18} className="senderid-advisory-icon" />
          <p className="senderid-advisory-text">
            <strong>Genesis OS Managed Service:</strong> In Ghana, SMS Sender IDs are strictly regulated by the <strong>National Communications Authority (NCA)</strong>. You request your Sender ID here, and the <strong>Genesis OS team registers and verifies it with all Ghanaian telecom networks on your school's behalf</strong> (typically takes 24–72 business hours).
          </p>
        </div>

        {/* Modal Body */}
        <div className="senderid-modal-body">
          {activeTab === 'FORM' ? (
            /* Left Form */
            <form className="senderid-form" onSubmit={handleSubmit}>
              {errorMessage && (
                <div style={{ padding: '0.65rem 0.85rem', borderRadius: '0.5rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.8rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Sender ID Input */}
              <div className="senderid-field">
                <div className="senderid-label-row">
                  <label className="senderid-label">Desired Sender ID (Max 11 Chars)</label>
                  <span className={`senderid-char-counter ${senderIdInput.length >= 11 ? 'limit' : ''}`}>
                    {senderIdInput.length} / 11
                  </span>
                </div>
                <input
                  type="text"
                  className="senderid-input"
                  placeholder="e.g. ADINKRA-SCH"
                  value={senderIdInput}
                  onChange={handleSenderIdChange}
                  maxLength={11}
                  required
                />
                <p className="senderid-helper-text">
                  Letters, numbers, hyphens (-) and dots (.). No spaces. Example: <code>ACHIMOTA</code>, <code>PRESEC-LEGON</code>
                </p>
              </div>

              {/* Official Institution Name */}
              <div className="senderid-field">
                <label className="senderid-label">Official Legal School Name (Optional)</label>
                <input
                  type="text"
                  className="senderid-input senderid-input-regular"
                  placeholder="Defaults to your registered school name"
                  value={orgName}
                  onChange={e => setOrgName(e.target.value)}
                />
              </div>

              {/* Notification Purpose */}
              <div className="senderid-field">
                <label className="senderid-label">Notification Use Cases (Optional)</label>
                <div className="senderid-purpose-grid">
                  {COMMON_PURPOSES.map(p => {
                    const isChecked = selectedPurposes.includes(p);
                    return (
                      <div
                        key={p}
                        className={`senderid-purpose-chip ${isChecked ? 'checked' : ''}`}
                        onClick={() => togglePurpose(p)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          style={{ cursor: 'pointer' }}
                        />
                        <span>{p}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Supporting Document Upload */}
              <div className="senderid-field">
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileChange}
                />
                {!documentFile ? (
                  <div className="senderid-dropzone" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={20} className="senderid-dropzone-icon" />
                    <p className="senderid-dropzone-title">Upload School Letterhead or GES Certificate</p>
                    <p className="senderid-dropzone-sub">PDF, JPG, or PNG up to 5MB</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.85rem', background: '#f1f5f9', borderRadius: '0.5rem' }}>
                    <span className="senderid-file-badge">
                      <FileText size={14} /> {documentFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDocumentFile(null)}
                      style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '0.75rem' }}
                    >
                      Remove
                    </button>
                  </div>
                )}
                <p className="senderid-helper-text">
                  A signed letter on school letterhead stating authorization speeds up telco approval.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  className="senderid-btn-primary"
                  disabled={isSubmitting || !senderIdInput.trim()}
                >
                  {isSubmitting ? <Loader2 size={15} className="spin" /> : null}
                  <span>Submit Application to Genesis OS</span>
                </button>
              </div>
            </form>
          ) : (
            /* Application Status & Timeline */
            <div className="senderid-timeline-container">
              {effectiveLatestRequest ? (
                <>
                  <div style={{ padding: '0.85rem 1rem', borderRadius: '0.75rem', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Requested Sender ID:</span>
                      <span style={{ fontSize: '1rem', fontWeight: 800, color: '#4f46e5', letterSpacing: '0.04em' }}>
                        {effectiveLatestRequest.requested_sender_id}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.35rem' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Application Status:</span>
                      <span className={`comm-senderid-chip badge-${effectiveLatestRequest.status.toLowerCase()}`}>
                        {effectiveLatestRequest.status_display}
                      </span>
                    </div>
                  </div>

                  {effectiveLatestRequest.status === 'REJECTED' && (
                    <div style={{ padding: '0.85rem 1rem', borderRadius: '0.75rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.82rem', marginBottom: '0.75rem' }}>
                      <strong>Feedback from Genesis OS Compliance / Telco:</strong>
                      <p style={{ margin: '0.25rem 0 0.5rem' }}>{effectiveLatestRequest.rejection_reason || 'Document could not be verified.'}</p>
                      <button
                        type="button"
                        className="senderid-btn-ghost"
                        onClick={() => setActiveTab('FORM')}
                        style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem' }}
                      >
                        Submit Corrected Application
                      </button>
                    </div>
                  )}

                  {/* Step Timeline */}
                  <div className="senderid-timeline-step completed">
                    <div className="senderid-timeline-icon">✓</div>
                    <div className="senderid-timeline-content">
                      <div className="senderid-timeline-title">Application Lodged</div>
                      <p className="senderid-timeline-desc">
                        Application received by Genesis OS on {new Date(effectiveLatestRequest.created_at).toLocaleDateString('en-GB')}.
                      </p>
                    </div>
                  </div>

                  <div className={`senderid-timeline-step ${['SUBMITTED_TO_TELCO', 'APPROVED'].includes(effectiveLatestRequest.status) ? 'completed' : 'active'}`}>
                    <div className="senderid-timeline-icon">
                      {['SUBMITTED_TO_TELCO', 'APPROVED'].includes(effectiveLatestRequest.status) ? '✓' : '2'}
                    </div>
                    <div className="senderid-timeline-content">
                      <div className="senderid-timeline-title">Genesis OS Compliance Review</div>
                      <p className="senderid-timeline-desc">
                        Our compliance team inspects your institution's authorization document and formats the NCA registration dossier.
                      </p>
                    </div>
                  </div>

                  <div className={`senderid-timeline-step ${effectiveLatestRequest.status === 'APPROVED' ? 'completed' : effectiveLatestRequest.status === 'SUBMITTED_TO_TELCO' ? 'active' : ''}`}>
                    <div className="senderid-timeline-icon">
                      {effectiveLatestRequest.status === 'APPROVED' ? '✓' : '3'}
                    </div>
                    <div className="senderid-timeline-content">
                      <div className="senderid-timeline-title">Submitted to Ghanaian Telecoms</div>
                      <p className="senderid-timeline-desc">
                        Genesis OS submits your Sender ID for network whitelisting on MTN, Telecel, and AT Ghana firewalls (24–72h).
                      </p>
                    </div>
                  </div>

                  <div className={`senderid-timeline-step ${effectiveLatestRequest.status === 'APPROVED' ? 'completed' : ''}`}>
                    <div className="senderid-timeline-icon">
                      {effectiveLatestRequest.status === 'APPROVED' ? '✓' : '4'}
                    </div>
                    <div className="senderid-timeline-content">
                      <div className="senderid-timeline-title">Approved & Active</div>
                      <p className="senderid-timeline-desc">
                        Whitelisting confirmed. All subsequent student attendance alerts, fee notices, and OTPs will display your custom name.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                  <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No active Sender ID application found.</p>
                  <button type="button" className="senderid-btn-primary" onClick={() => setActiveTab('FORM')} style={{ margin: '0.5rem auto 0' }}>
                    Request Custom Sender ID
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Right: Live Mobile Handset Mockup */}
          <div className="senderid-preview-panel">
            <span className="senderid-preview-label">
              <Smartphone size={13} /> Live Handset Preview
            </span>

            <div className="phone-mockup-frame">
              <div className="phone-mockup-screen">
                <div className="phone-screen-header">
                  <div className="phone-sender-name">{previewSender}</div>
                  <div className="phone-sender-sub">SMS / Text Message</div>
                </div>

                <div className="phone-screen-body">
                  <div className="phone-sms-bubble">
                    Notice from {previewSender}: Kwame Mensah is present in school today ({new Date().toLocaleDateString('en-GB')}).
                    <div className="phone-sms-time">08:15 AM</div>
                  </div>

                  <div className="phone-sms-bubble" style={{ background: '#e0e7ff', color: '#1e1b4b' }}>
                    [{previewSender}] Your verification code is: 4892. Valid for 5 minutes.
                    <div className="phone-sms-time">Just now</div>
                  </div>
                </div>
              </div>
            </div>

            <p style={{ fontSize: '0.7rem', color: '#64748b', textAlign: 'center', marginTop: '0.75rem', lineHeight: 1.35 }}>
              This preview shows how SMS alerts and OTPs will appear to parents and guardians on their mobile devices.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="senderid-modal-footer">
          <div>
            {effectiveLatestRequest && (
              <button
                type="button"
                className="senderid-btn-ghost"
                onClick={() => setActiveTab(prev => prev === 'FORM' ? 'STATUS' : 'FORM')}
              >
                {activeTab === 'FORM' ? 'View Application Status' : 'Submit New / Another Request'}
              </button>
            )}
          </div>
          <button type="button" className="senderid-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
