import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Mail, 
  Phone, 
  Save, 
  RotateCcw, 
  Lock, 
  Info, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  ExternalLink,
  ArrowRight
} from 'lucide-react';
import { 
  getAttendanceCommunicationSettings, 
  saveAttendanceCommunicationSettings 
} from '../../api/admin/attendance';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import SenderIdModal from '../../components/Admin/SenderId/SenderIdModal';
import './AdminAttendanceConfig.css';

const STATUS_CONFIGS = [
  { key: 'absent', label: 'Absent', badgeClass: 'badge-ABSENT' },
  { key: 'late', label: 'Late', badgeClass: 'badge-LATE' },
  { key: 'present', label: 'Present', badgeClass: 'badge-PRESENT' },
  { key: 'excused', label: 'Excused', badgeClass: 'badge-EXCUSED' }
];

const AVAILABLE_TAGS = [
  { tag: '{student}', label: "Student Name", desc: "Full name of the ward" },
  { tag: '{school}', label: "School Name", desc: "Your institution's name" },
  { tag: '{class}', label: "Class / Form", desc: "e.g. Basic 4, JHS 1" },
  { tag: '{date}', label: "Attendance Date", desc: "Formatted date of attendance" },
  { tag: '{status}', label: "Status", desc: "e.g. Absent, Late, Present" }
];

export default function AdminAttendanceConfig() {
  const navigate = useNavigate();
  const { notifySuccess, notifyError } = usePremiumNotification();

  const [activeChannel, setActiveChannel] = useState('EMAIL'); // 'EMAIL' | 'SMS'
  const [activeStatus, setActiveStatus] = useState('absent'); // 'absent' | 'late' | 'present' | 'excused'

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [schoolInfo, setSchoolInfo] = useState({
    name: 'Your School',
    primaryColor: '#4f46e5',
    senderId: 'GenesisOS'
  });
  const [senderIdModalOpen, setSenderIdModalOpen] = useState(false);

  const [subscriptionInfo, setSubscriptionInfo] = useState({
    has_sms: false,
    has_email: false,
    plan_name: 'Standard Plan'
  });

  const hasSubscriptionFeature = useAuthStore(state => state.hasSubscriptionFeature);
  const isSmsSupportedAuth = hasSubscriptionFeature('attendance_notification_sms') || hasSubscriptionFeature('attendance_sms') || hasSubscriptionFeature('comm_sms');
  const isEmailSupportedAuth = hasSubscriptionFeature('attendance_notification_email') || hasSubscriptionFeature('attendance_email') || hasSubscriptionFeature('comm_email');

  const canEditSms = isSmsSupportedAuth || subscriptionInfo.has_sms;
  const canEditEmail = isEmailSupportedAuth || subscriptionInfo.has_email;
  const isCurrentChannelSubscribed = activeChannel === 'SMS' ? canEditSms : canEditEmail;

  const [templates, setTemplates] = useState({
    sms_absent: '',
    sms_late: '',
    sms_present: '',
    sms_excused: '',
    email_absent: '',
    email_late: '',
    email_present: '',
    email_excused: ''
  });

  const [defaults, setDefaults] = useState({
    sms: {},
    email: {}
  });

  const textareaRef = useRef(null);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await getAttendanceCommunicationSettings();
      if (res) {
        setSchoolInfo({
          name: res.school_name || 'Genesis School',
          primaryColor: res.primary_color || '#4f46e5',
          senderId: res.sms_sender_id || res.hubtel_sender_id || 'GenesisOS'
        });

        const hasSms = Boolean(res.has_sms_feature);
        const hasEmail = Boolean(res.has_email_feature);

        setSubscriptionInfo({
          has_sms: hasSms,
          has_email: hasEmail,
          plan_name: res.plan_name || 'Standard Plan'
        });

        // Set initial active channel to one that is enabled
        if ((!hasEmail && !isEmailSupportedAuth) && (hasSms || isSmsSupportedAuth)) {
          setActiveChannel('SMS');
        } else {
          setActiveChannel('EMAIL');
        }

        setTemplates({
          sms_absent: res.sms_template_absent || '',
          sms_late: res.sms_template_late || '',
          sms_present: res.sms_template_present || '',
          sms_excused: res.sms_template_excused || '',
          email_absent: res.email_template_absent || '',
          email_late: res.email_template_late || '',
          email_present: res.email_template_present || '',
          email_excused: res.email_template_excused || ''
        });

        if (res.defaults) {
          setDefaults(res.defaults);
        }
      }
    } catch (err) {
      notifyError?.('Failed to load attendance communication settings');
    } finally {
      setLoading(false);
    }
  };

  const currentTemplateKey = `${activeChannel.toLowerCase()}_${activeStatus}`;
  const currentText = templates[currentTemplateKey] || '';

  const handleTextChange = (e) => {
    if (!isCurrentChannelSubscribed) return;
    const val = e.target.value;
    setTemplates(prev => ({
      ...prev,
      [currentTemplateKey]: val
    }));
  };

  // Insert tag at current cursor position
  const insertTag = (tag) => {
    if (!isCurrentChannelSubscribed) return;
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const before = currentText.substring(0, start);
    const after = currentText.substring(end);
    const newText = `${before}${tag}${after}`;

    setTemplates(prev => ({
      ...prev,
      [currentTemplateKey]: newText
    }));

    // Restore cursor position after state update
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tag.length, start + tag.length);
    }, 0);
  };

  // Reset current template to default
  const handleResetCurrent = () => {
    if (!isCurrentChannelSubscribed) return;
    const defaultVal = defaults[activeChannel.toLowerCase()]?.[activeStatus];
    if (!defaultVal) return;

    setTemplates(prev => ({
      ...prev,
      [currentTemplateKey]: defaultVal
    }));
    notifySuccess?.(`Reset ${activeStatus.toUpperCase()} ${activeChannel} template to standard copy.`);
  };

  // Save all templates to server
  const handleSaveAll = async () => {
    if (!isCurrentChannelSubscribed) {
      notifyError?.(`Editing ${activeChannel} templates is locked on your current plan.`);
      return;
    }

    try {
      setSaving(true);
      const payload = {};

      if (canEditSms) {
        payload.sms_template_absent = templates.sms_absent;
        payload.sms_template_late = templates.sms_late;
        payload.sms_template_present = templates.sms_present;
        payload.sms_template_excused = templates.sms_excused;
      }

      if (canEditEmail) {
        payload.email_template_absent = templates.email_absent;
        payload.email_template_late = templates.email_late;
        payload.email_template_present = templates.email_present;
        payload.email_template_excused = templates.email_excused;
      }

      const res = await saveAttendanceCommunicationSettings(payload);
      if (res?.success) {
        notifySuccess?.('Attendance message templates saved successfully.');
      } else {
        notifyError?.(res?.detail || 'Failed to save templates.');
      }
    } catch (err) {
      notifyError?.(err?.data?.detail || 'An error occurred while saving templates.');
    } finally {
      setSaving(false);
    }
  };

  // Live formatted text for preview
  const getPreviewText = () => {
    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const statusLabel = STATUS_CONFIGS.find(s => s.key === activeStatus)?.label || 'Present';

    return (currentText || '')
      .replace(/{student}/g, 'Justice Quaye')
      .replace(/{school}/g, schoolInfo.name)
      .replace(/{class}/g, 'Basic 4')
      .replace(/{date}/g, todayStr)
      .replace(/{status}/g, statusLabel);
  };

  // SMS segment estimation (standard 160 GSM chars per segment)
  const smsLength = currentText.length;
  const smsSegments = Math.ceil(smsLength / 160) || 1;

  if (loading) {
    return (
      <div className="attendance-config-container" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <p style={{ color: 'var(--color-text-muted)' }}>Loading attendance communication configurations...</p>
      </div>
    );
  }

  return (
    <div className="attendance-config-container">
      {/* Page Header */}
      <div className="config-header">
        <div className="config-title-group">
          <h1>Configure Attendance Messages</h1>
          <p>Customize the automated notice body dispatched to guardians for each daily attendance status.</p>
        </div>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving || !isCurrentChannelSubscribed}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 22px',
            background: isCurrentChannelSubscribed ? '#0284c7' : '#475569',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: (saving || !isCurrentChannelSubscribed) ? 'not-allowed' : 'pointer',
            opacity: isCurrentChannelSubscribed ? 1 : 0.6,
            boxShadow: isCurrentChannelSubscribed ? '0 4px 14px rgba(2, 132, 199, 0.3)' : 'none'
          }}
        >
          <Save size={16} />
          <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
        </button>
      </div>

      {/* Channel Switcher Tabs */}
      <div className="config-channel-tabs">
        <button
          type="button"
          onClick={() => setActiveChannel('EMAIL')}
          className={`channel-tab-btn ${activeChannel === 'EMAIL' ? 'active' : ''}`}
        >
          <Mail size={18} />
          <span>Email Templates</span>
          {!canEditEmail && (
            <span style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '3px', 
              fontSize: '0.7rem', 
              padding: '2px 6px', 
              borderRadius: '4px', 
              background: 'rgba(239, 68, 68, 0.2)', 
              color: '#ef4444',
              fontWeight: 700
            }}>
              <Lock size={10} /> Locked
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveChannel('SMS')}
          className={`channel-tab-btn ${activeChannel === 'SMS' ? 'active' : ''}`}
        >
          <Phone size={18} />
          <span>SMS Templates</span>
          {!canEditSms && (
            <span style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '3px', 
              fontSize: '0.7rem', 
              padding: '2px 6px', 
              borderRadius: '4px', 
              background: 'rgba(239, 68, 68, 0.2)', 
              color: '#ef4444',
              fontWeight: 700
            }}>
              <Lock size={10} /> Locked
            </span>
          )}
        </button>
      </div>

      {/* Main 2-Column Grid: Editor on Left, Live Mockup on Right */}
      <div className="config-grid-layout">
        
        {/* LEFT: Editor Panel */}
        <div className="config-editor-card">
          
          {/* Status Sub-Tabs */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
              Select Attendance Status:
            </label>
            <div className="status-subtabs">
              {STATUS_CONFIGS.map(sc => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setActiveStatus(sc.key)}
                  className={`status-subtab-btn ${activeStatus === sc.key ? 'active' : ''}`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Locked Channel Notice (if unsubscribed) */}
          {!isCurrentChannelSubscribed ? (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              padding: '14px 16px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              color: '#f87171'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Lock size={22} style={{ flexShrink: 0, color: '#ef4444' }} />
                <div>
                  <strong style={{ fontSize: '0.88rem', color: '#ef4444' }}>
                    {activeChannel} Package Required
                  </strong>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                    Your current plan (<strong>{subscriptionInfo.plan_name}</strong>) does not include <code>attendance_{activeChannel.toLowerCase()}</code>. Template editing is locked.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(PATHS.ADMIN.BILLING)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  background: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <span>Upgrade Plan</span>
                <ArrowRight size={12} />
              </button>
            </div>
          ) : (
            /* Info Banner when active */
            <div className="config-info-banner">
              <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '12px', flexWrap: 'wrap' }}>
                {activeChannel === 'EMAIL' ? (
                  <span>
                    <strong>Email Branding Policy:</strong> The email header banner and institutional footer are locked to maintain school branding. You are configuring the central notification body copy below.
                  </span>
                ) : (
                  <>
                    <span>
                      <strong>SMS Gateway Dispatch:</strong> Messages will be dispatched with registered sender ID <strong>{schoolInfo.senderId}</strong>. Keep under 160 characters to optimize single-segment billing.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSenderIdModalOpen(true)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        background: 'rgba(79, 70, 229, 0.12)',
                        border: '1px solid rgba(79, 70, 229, 0.3)',
                        color: '#4f46e5',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Sparkles size={12} />
                      <span>Custom Sender ID</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Tag Chips */}
          <div className="tag-chips-section">
            <label>Click to Insert Dynamic Placeholders</label>
            <div className="tag-chips-group">
              {AVAILABLE_TAGS.map(t => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => insertTag(t.tag)}
                  disabled={!isCurrentChannelSubscribed}
                  className="tag-chip-btn"
                  title={!isCurrentChannelSubscribed ? "Upgrade required" : t.desc}
                  style={!isCurrentChannelSubscribed ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                >
                  <span>+</span> {t.tag}
                </button>
              ))}
            </div>
          </div>

          {/* Textarea Editor */}
          <div className="template-textarea-wrapper">
            <textarea
              ref={textareaRef}
              value={currentText}
              onChange={handleTextChange}
              disabled={!isCurrentChannelSubscribed}
              placeholder={
                !isCurrentChannelSubscribed
                  ? `${activeChannel} template editing is locked. Please upgrade to the attendance_${activeChannel.toLowerCase()} package to customize copy.`
                  : `Enter custom ${activeChannel} message for ${activeStatus.toUpperCase()} attendance...`
              }
              className="template-textarea"
              style={!isCurrentChannelSubscribed ? { opacity: 0.6, cursor: 'not-allowed', background: 'var(--color-surface-soft, rgba(0,0,0,0.15))' } : {}}
            />
            <div className="textarea-footer">
              {activeChannel === 'SMS' ? (
                <span>
                  <strong>{smsLength}</strong> / 160 characters &bull; {smsSegments} SMS segment{smsSegments === 1 ? '' : 's'}
                </span>
              ) : (
                <span>
                  {currentText.split(/\s+/).filter(Boolean).length} words &bull; {currentText.length} characters
                </span>
              )}

              <span style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                Targeting: <strong>{activeStatus.toUpperCase()}</strong> status {!isCurrentChannelSubscribed && '(Read-Only)'}
              </span>
            </div>
          </div>

          {/* Editor Action Bar */}
          <div className="editor-actions-row">
            <button
              type="button"
              onClick={handleResetCurrent}
              disabled={!isCurrentChannelSubscribed}
              className="btn-reset-default"
              title={!isCurrentChannelSubscribed ? "Upgrade required" : "Restore standard Genesis OS template wording"}
              style={!isCurrentChannelSubscribed ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
            >
              <RotateCcw size={14} />
              <span>Reset to Default</span>
            </button>

            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              Edits reflect immediately in the live preview &rarr;
            </span>
          </div>
        </div>

        {/* RIGHT: Live Visual Preview */}
        <div className="config-preview-panel">
          <div className="preview-header-label">
            <span>{activeChannel === 'EMAIL' ? 'Branded Email Live Preview' : 'Mobile SMS Live Preview'}</span>
            <span className="preview-live-badge">
              <span className="live-dot" style={!isCurrentChannelSubscribed ? { background: '#ef4444', boxShadow: 'none' } : {}} />
              <span>{isCurrentChannelSubscribed ? 'Live Render' : 'Locked Plan Preview'}</span>
            </span>
          </div>

          {activeChannel === 'EMAIL' ? (
            /* EMAIL MOCKUP CARD */
            <div className="email-mockup-card">
              
              {/* LOCKED HEADER */}
              <div 
                className="email-locked-banner"
                style={{ backgroundColor: schoolInfo.primaryColor }}
              >
                <div className="banner-lock-badge">
                  <Lock size={10} /> Locked School Header
                </div>
                <h2>{schoolInfo.name}</h2>
                <p>Daily Attendance Notification</p>
              </div>

              {/* EDITABLE BODY CONTENT */}
              <div className="email-body-content">
                <p className="email-salutation">Dear Parent / Guardian,</p>
                <p className="email-intro">
                  This is an automated attendance update regarding your ward <strong>Justice Quaye</strong> for today, <strong>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</strong>.
                </p>

                <div className="email-status-card">
                  <div className={`email-status-badge badge-${activeStatus.toUpperCase()}`}>
                    {STATUS_CONFIGS.find(s => s.key === activeStatus)?.label || activeStatus}
                  </div>
                  <p className="email-rendered-message">
                    {getPreviewText() || <em style={{ opacity: 0.5 }}>Message body is empty...</em>}
                  </p>
                </div>

                <table className="email-details-table">
                  <tbody>
                    <tr>
                      <td className="lbl">Student Name:</td>
                      <td><strong>Justice Quaye</strong></td>
                    </tr>
                    <tr>
                      <td className="lbl">Admission Number:</td>
                      <td>AIS/S/2026/0041</td>
                    </tr>
                    <tr>
                      <td className="lbl">Class / Form:</td>
                      <td>Basic 4</td>
                    </tr>
                    <tr>
                      <td className="lbl">Date:</td>
                      <td>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    </tr>
                  </tbody>
                </table>

                <p style={{ marginTop: '20px', fontSize: '0.8rem', color: '#64748b' }}>
                  If you have any questions regarding this attendance record, please contact the school administration.
                </p>
              </div>

              {/* LOCKED FOOTER */}
              <div className="email-locked-footer">
                <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.65rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Lock size={10} /> Locked Footer
                </div>
                <p style={{ margin: 0 }}>Sent via Genesis OS &mdash; {schoolInfo.name}</p>
              </div>
            </div>
          ) : (
            /* SMS SMARTPHONE MOCKUP */
            <div className="sms-phone-frame">
              <div className="phone-speaker-bar" />
              <div 
                className="sms-convo-header" 
                style={{ cursor: 'pointer' }}
                onClick={() => setSenderIdModalOpen(true)}
                title="Click to request custom SMS Sender ID for your school"
              >
                <div className="sms-sender-title">{schoolInfo.senderId}</div>
                <div className="sms-sender-sub">Direct SMS Gateway &bull; <span style={{ textDecoration: 'underline' }}>Change</span></div>
              </div>

              <div className="sms-chat-area">
                <div className="sms-message-bubble">
                  {getPreviewText() || <em style={{ opacity: 0.7 }}>SMS template is empty...</em>}
                  <div className="sms-timestamp">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} &bull; Delivered
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Custom SMS Sender ID Request Modal */}
      <SenderIdModal
        isOpen={senderIdModalOpen}
        onClose={() => setSenderIdModalOpen(false)}
        currentSenderId={schoolInfo.senderId}
        onStatusUpdated={loadSettings}
      />
    </div>
  );
}
