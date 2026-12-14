import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Mail, MessageSquare, Globe, Loader2, CheckCircle2,
  X, RefreshCw, Send, Eye, RotateCcw, GraduationCap, Building2,
  Search, UserCheck, Users, Plus, Receipt, ShieldAlert,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import PremiumModal from '../../../components/Common/PremiumModal';
import SenderIdModal from '../../../components/Admin/SenderId/SenderIdModal';
import { API_BASE_URL } from '../../../api/config';
import { useTitle } from '../../../hooks/useTitle';
import './CommunicationsHub.css';

const STATUS_META = {
  DRAFT:          { label: 'Draft',      tone: 'draft' },
  SENDING:        { label: 'Sending',    tone: 'sending' },
  SENT:           { label: 'Sent',       tone: 'sent' },
  PARTIALLY_SENT: { label: 'Partial',    tone: 'failed' },
  FAILED:         { label: 'Failed',     tone: 'failed' },
};

const FEE_REMINDER_TEMPLATES = {
  standard: {
    title: 'Outstanding School Fees Reminder',
    body: `Dear {guardian_name},

This is a gentle reminder that your ward(s) {student_name} have an outstanding fee balance of {fee_balance}.

Kindly make arrangements to settle this balance at the accounts office or through our official payment portal as soon as possible.

Thank you,
School Administration`,
  },
  urgent: {
    title: 'Urgent: Outstanding Fee Notice',
    body: `Dear {guardian_name},

Our records indicate that fees for {ward_breakdown} remain unpaid with an outstanding total balance of {fee_balance}.

Please settle this outstanding balance immediately to avoid disruption to your ward's schooling.

Thank you,
Bursar's Office`,
  },
};

const extractErrorMessage = (data, fallback = 'An unexpected error occurred.') => {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (data.error && typeof data.error === 'string') return data.error;
  if (data.message && typeof data.message === 'string') return data.message;
  if (data.detail && typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.channels) && data.channels.length > 0 && typeof data.channels[0] === 'string') {
    return data.channels[0];
  }
  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0 && typeof data.non_field_errors[0] === 'string') {
    return data.non_field_errors[0];
  }
  if (typeof data === 'object') {
    for (const key of Object.keys(data)) {
      const val = data[key];
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') {
        return val[0];
      }
      if (typeof val === 'string' && val.trim()) {
        return val;
      }
    }
  }
  return fallback;
};

export default function CommunicationsHub() {
  useTitle('Communications Center');
  const { accessToken, hasSubscriptionFeature } = useAuthStore();
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false);
  const [upsellFeature, setUpsellFeature] = useState('comm_email');
  
  const authHeaders = useCallback(
    () => ({ Authorization: `Bearer ${accessToken}` }),
    [accessToken]
  );

  // ---- Reference data -----------------------------------------------
  const [forms, setForms] = useState([]);
  const [departments, setDepartments] = useState([]);

  // ---- SMS credit ----------------------------------------------------
  const [credit, setCredit] = useState({ balance: '0.00', cost_per_sms: '0.0500' });
  const [creditLoading, setCreditLoading] = useState(true);

  // ---- Sender ID ----------------------------------------------------
  const [senderIdInfo, setSenderIdInfo] = useState({
    current_sender_id: 'GenesisOs',
    is_default: true,
    can_request: true,
    latest_request: null,
  });
  const [senderIdModalOpen, setSenderIdModalOpen] = useState(false);

  // ---- Filter & Search -----------------------------------------------
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // ---- Composer (On-demand) -------------------------------------------
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeDraftId, setComposeDraftId] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [channels, setChannels] = useState(() => ({
    EMAIL: Boolean(hasSubscriptionFeature('comm_email')),
    SMS: false,
  }));

  // Synchronize default channels to active subscription features when opening composer
  useEffect(() => {
    if (!composeDraftId && !isComposeOpen) {
      setChannels({
        EMAIL: Boolean(hasSubscriptionFeature('comm_email')),
        SMS: false,
      });
    }
  }, [hasSubscriptionFeature, composeDraftId, isComposeOpen]);

  const handleOpenCompose = () => {
    if (!composeDraftId) {
      setChannels({
        EMAIL: Boolean(hasSubscriptionFeature('comm_email')),
        SMS: false,
      });
    }
    setIsComposeOpen(true);
  };
  const [audienceType, setAudienceType] = useState('');
  const [formsSel, setFormsSel] = useState([]);
  const [deptsSel, setDeptsSel] = useState([]);
  const [studentsSel, setStudentsSel] = useState([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState([]);
  const [studentSearching, setStudentSearching] = useState(false);
  const [studentMsg, setStudentMsg] = useState(null);

  // ---- Fee Debtors Scope ----------------------------------------------
  const [debtorForm, setDebtorForm] = useState('');
  const [debtorMinBalance, setDebtorMinBalance] = useState('0');
  const [debtorCount, setDebtorCount] = useState(null);
  const [debtorCountLoading, setDebtorCountLoading] = useState(false);

  const [preview, setPreview] = useState(null);
  const [composeBusy, setComposeBusy] = useState(false);
  const [composeMsg, setComposeMsg] = useState(null);

  // ---- Send Preview Confirmation Modal --------------------------------
  const [confirmSendModal, setConfirmSendModal] = useState(null);
  const [confirmSendBusy, setConfirmSendBusy] = useState(false);
  const [confirmSendError, setConfirmSendError] = useState(null);
  const [broadBroadcastAcknowledged, setBroadBroadcastAcknowledged] = useState(false);
  const confirmSendModalRef = useRef(null);
  const confirmSendBackRef = useRef(null);

  useEffect(() => {
    if (!confirmSendModal) return undefined;
    const previousFocus = document.activeElement;
    confirmSendBackRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [confirmSendModal]);

  // ---- Announcements ---------------------------------------------------
  const [announcements, setAnnouncements] = useState([]);
  const [annLoading, setAnnLoading] = useState(true);
  const [annActionId, setAnnActionId] = useState(null);

  // ---- Modals -----------------------------------------------------------
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('50');
  const [topupData, setTopupData] = useState(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMsg, setTopupMsg] = useState(null);

  const [deliverOpen, setDeliverOpen] = useState(null);
  const [dispatches, setDispatches] = useState([]);
  const [syncingStatus, setSyncingStatus] = useState(false);

  const [retryOpen, setRetryOpen] = useState(null);
  const [retryFixes, setRetryFixes] = useState({});
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryMsg, setRetryMsg] = useState(null);

  // ---- Loaders -----------------------------------------------------------
  const loadCredit = useCallback(async () => {
    setCreditLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/sms-credit/`, { headers: authHeaders() });
      if (res.ok) setCredit(await res.json());
    } catch { /* ignore */ } finally { setCreditLoading(false); }
  }, [authHeaders]);

  const loadAnnouncements = useCallback(async () => {
    setAnnLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.results || data || []);
      }
    } catch { /* ignore */ } finally { setAnnLoading(false); }
  }, [authHeaders]);

  const loadSenderIdStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/communications/sender-id/status/`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setSenderIdInfo(data);
      }
    } catch { /* ignore */ }
  }, [authHeaders]);

  useEffect(() => {
    loadCredit();
    loadAnnouncements();
    loadSenderIdStatus();
    const h = authHeaders();
    Promise.all([
      fetch(`${API_BASE_URL}/academics/forms/`, { headers: h }).then(r => r.ok ? r.json() : []),
      fetch(`${API_BASE_URL}/academics/departments/`, { headers: h }).then(r => r.ok ? r.json() : []),
    ]).then(([f, d]) => {
      setForms((f.results || f || []));
      setDepartments((d.results || d || []));
    }).catch(() => {});

    if (!window.PaystackPop) {
      const script = document.createElement('script');
      script.src = "https://js.paystack.co/v1/inline.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [authHeaders, loadCredit, loadAnnouncements]);

  // ---- Live Debtor Count Query ------------------------------------------
  useEffect(() => {
    if (audienceType !== 'FEE_DEBTORS') return;
    setDebtorCountLoading(true);
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (debtorMinBalance) params.append('min_balance', debtorMinBalance);
      if (debtorForm) params.append('form_id', debtorForm);
      fetch(`${API_BASE_URL}/communications/announcements/debtor-count/?${params.toString()}`, {
        headers: authHeaders(),
      })
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) setDebtorCount(data);
        })
        .catch(() => {})
        .finally(() => setDebtorCountLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [audienceType, debtorForm, debtorMinBalance, authHeaders]);

  // ---- Filtered Announcements -------------------------------------------
  const filteredAnnouncements = useMemo(() => {
    return announcements.filter(ann => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'SENT' && ann.status !== 'SENT') return false;
        if (statusFilter === 'SENDING' && ann.status !== 'SENDING') return false;
        if (statusFilter === 'DRAFT' && ann.status !== 'DRAFT') return false;
        if (statusFilter === 'FAILED' && ann.status !== 'FAILED' && ann.status !== 'PARTIALLY_SENT') return false;
      }
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesTitle = (ann.title || '').toLowerCase().includes(query);
        const matchesAuthor = (ann.created_by_name || '').toLowerCase().includes(query);
        if (!matchesTitle && !matchesAuthor) return false;
      }
      return true;
    });
  }, [announcements, statusFilter, searchTerm]);

  // ---- Composer helpers --------------------------------------------------
  const handleSelectAudience = (key) => {
    setAudienceType(key);
    if (key === 'FEE_DEBTORS') {
      if (!title.trim()) {
        setTitle(FEE_REMINDER_TEMPLATES.standard.title);
      }
      if (!body.trim()) {
        setBody(FEE_REMINDER_TEMPLATES.standard.body);
      }
    }
  };

  const basePayload = () => ({
    title,
    body,
    channels: Object.entries(channels).filter(([, v]) => v).map(([k]) => k),
    audience_type: audienceType,
    audience_forms: audienceType === 'BY_FORM' ? formsSel : [],
    audience_departments: audienceType === 'BY_DEPARTMENT' ? deptsSel : [],
    audience_students: audienceType === 'BY_STUDENTS' ? studentsSel.map(s => s.id) : [],
    debtor_form: audienceType === 'FEE_DEBTORS' && debtorForm ? Number(debtorForm) : null,
    debtor_min_balance: audienceType === 'FEE_DEBTORS' && debtorMinBalance ? parseFloat(debtorMinBalance) : 0,
  });

  const resetComposer = () => {
    setTitle('');
    setBody('');
    setChannels({
      EMAIL: Boolean(hasSubscriptionFeature('comm_email')),
      SMS: false,
    });
    setAudienceType('');
    setFormsSel([]);
    setDeptsSel([]);
    setStudentsSel([]);
    setStudentResults([]);
    setStudentQuery('');
    setDebtorForm('');
    setDebtorMinBalance('0');
    setDebtorCount(null);
    setComposeDraftId(null);
    setPreview(null);
    setComposeMsg(null);
    setIsComposeOpen(false);
  };

  const saveDraft = async () => {
    if (!title.trim() || !body.trim()) {
      setComposeMsg({ tone: 'danger', text: 'Title and message body are required.' });
      return null;
    }
    const activeChannels = Object.entries(channels).filter(([, v]) => v).map(([k]) => k);
    if (activeChannels.length === 0) {
      setComposeMsg({ tone: 'danger', text: 'Please select at least one delivery channel (Email or SMS).' });
      return null;
    }
    if (!audienceType) {
      setComposeMsg({ tone: 'danger', text: 'Choose a target audience before saving or sending.' });
      return null;
    }
    setComposeBusy(true);
    setComposeMsg(null);
    try {
      let id = composeDraftId;
      let res;
      if (id) {
        res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/`, {
          method: 'PATCH', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify(basePayload()),
        });
      } else {
        res = await fetch(`${API_BASE_URL}/communications/announcements/`, {
          method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify(basePayload()),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Could not save draft.'));
      const saved = data;
      if (!id) {
        setComposeDraftId(saved.id);
        setAnnouncements(prev => [saved, ...prev]);
      } else {
        setAnnouncements(prev => prev.map(a => a.id === saved.id ? saved : a));
      }
      setComposeMsg({ tone: 'success', text: `Draft saved${!id ? ' — ready for preview.' : '.'}` });
      setComposeBusy(false);
      return saved.id;
    } catch (e) {
      setComposeMsg({ tone: 'danger', text: e.message });
      setComposeBusy(false);
      return null;
    }
  };

  const runPreview = async () => {
    const id = composeDraftId || await saveDraft();
    if (!id) return;
    setComposeBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/preview/`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Could not preview audience.'));
      setPreview(data);
    } catch (e) {
      setComposeMsg({ tone: 'danger', text: e.message });
    } finally { setComposeBusy(false); }
  };

  // ---- Open Preview Confirmation Step before Sending ---------------------
  const initiateSendWithPreview = async () => {
    if (!title.trim() || !body.trim()) {
      setComposeMsg({ tone: 'danger', text: 'Title and message body are required.' });
      return;
    }
    const activeChannels = Object.entries(channels).filter(([, v]) => v).map(([k]) => k);
    if (activeChannels.length === 0) {
      setComposeMsg({ tone: 'danger', text: 'Please select at least one delivery channel (Email or SMS).' });
      return;
    }
    const id = composeDraftId || await saveDraft();
    if (!id) return;

    setComposeBusy(true);
    setComposeMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/preview/`, { headers: authHeaders() });
      const previewData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(previewData, 'Could not generate preview.'));
      
      setConfirmSendModal({
        id,
        title,
        body,
        channels: Object.entries(channels).filter(([, v]) => v).map(([k]) => k),
        audienceType,
        previewData,
        isFromCompose: true,
      });
      setConfirmSendError(null);
      setBroadBroadcastAcknowledged(false);
    } catch (e) {
      setComposeMsg({ tone: 'danger', text: e.message });
    } finally {
      setComposeBusy(false);
    }
  };

  const initiateExistingSendWithPreview = async (ann) => {
    setAnnActionId(ann.id);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${ann.id}/preview/`, { headers: authHeaders() });
      const previewData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(previewData, 'Could not generate preview.'));

      setConfirmSendModal({
        id: ann.id,
        title: ann.title,
        body: ann.body,
        channels: ann.channels || [],
        audienceType: ann.audience_type,
        previewData,
        isFromCompose: false,
      });
      setConfirmSendError(null);
      setBroadBroadcastAcknowledged(false);
    } catch (e) {
      alert(e.message);
    } finally {
      setAnnActionId(null);
    }
  };

  const executeSend = async () => {
    if (!confirmSendModal) return;
    const { id, isFromCompose } = confirmSendModal;
    setConfirmSendBusy(true);
    setConfirmSendError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/send/`, {
        method: 'POST', headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Could not send announcement.'));

      if (data.announcement) {
        setAnnouncements(prev => prev.map(a => a.id === data.announcement.id ? data.announcement : a));
      }

      setConfirmSendModal(null);
      if (isFromCompose) {
        setComposeMsg({ tone: 'info', text: 'Broadcast dispatching in batches...' });
      }
      await processBatches(id, isFromCompose);
    } catch (e) {
      setConfirmSendError(e.message);
    } finally {
      setConfirmSendBusy(false);
    }
  };

  const searchStudents = async () => {
    const q = studentQuery.trim();
    if (!q) return;
    setStudentSearching(true);
    setStudentMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/student-search/?q=${encodeURIComponent(q)}`, { headers: authHeaders() });
      if (!res.ok) throw new Error('Could not search students.');
      const list = await res.json();
      setStudentResults(list);
      if (!list.length) setStudentMsg({ tone: 'info', text: 'No students match that search.' });
    } catch (e) {
      setStudentMsg({ tone: 'danger', text: e.message });
    } finally { setStudentSearching(false); }
  };

  const toggleStudent = (s) => {
    setStudentsSel(prev => (
      prev.some(x => x.id === s.id) ? prev.filter(x => x.id !== s.id) : [...prev, s]
    ));
  };

  const processBatches = async (id, isCompose = false) => {
    let remaining = 1;
    while (remaining > 0) {
      try {
        const res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/process-batch/`, {
          method: 'POST', 
          headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ limit: 50 })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(extractErrorMessage(data, 'Batch processing failed.'));
        remaining = data.remaining;
        
        if (data.announcement) {
          setAnnouncements(prev => prev.map(a => a.id === id ? data.announcement : a));
        }
        
        if (isCompose) {
          setComposeMsg({ tone: 'info', text: `Sending... ${data.announcement.total_dispatched} / ${data.announcement.total_recipients} processed.` });
        }
      } catch (e) {
        if (isCompose) setComposeMsg({ tone: 'danger', text: e.message });
        else alert(e.message);
        break;
      }
    }
    
    if (remaining === 0) {
       loadCredit();
       if (isCompose) {
          setComposeMsg({ tone: 'success', text: 'Broadcast complete!' });
          setTimeout(() => {
            resetComposer();
          }, 1200);
       }
    }
  };

  const openDelivery = async (ann) => {
    setDeliverOpen(ann);
    setDispatches([]);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${ann.id}/dispatches/?limit=500`, { headers: authHeaders() });
      if (res.ok) setDispatches(await res.json());
    } catch { /* ignore */ }
  };

  const handleSyncStatus = async () => {
    if (!deliverOpen || syncingStatus) return;
    setSyncingStatus(true);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${deliverOpen.id}/sync-status/`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to sync status with SMS Gateway.'));
      if (data.announcement) {
        setDeliverOpen(data.announcement);
        setAnnouncements(prev => prev.map(a => a.id === data.announcement.id ? data.announcement : a));
      }
      // Refresh dispatches list
      const dRes = await fetch(`${API_BASE_URL}/communications/announcements/${deliverOpen.id}/dispatches/?limit=500`, { headers: authHeaders() });
      if (dRes.ok) setDispatches(await dRes.json());
    } catch (e) {
      alert(e.message);
    } finally {
      setSyncingStatus(false);
    }
  };

  const openRetry = (ann) => {
    setRetryOpen(ann);
    setRetryFixes({});
    setRetryMsg(null);
    fetch(`${API_BASE_URL}/communications/announcements/${ann.id}/dispatches/?status=FAILED&limit=500`, { headers: authHeaders() })
      .then(r => r.ok ? r.json() : [])
      .then(list => {
        const map = {};
        list.forEach(d => { map[d.id] = { recipient_phone: d.recipient_phone, recipient_email: d.recipient_email }; });
        setRetryFixes(map);
      })
      .catch(() => {});
  };

  const submitRetry = async () => {
    const fixes = Object.entries(retryFixes).map(([id, fix]) => ({ id: Number(id), ...fix }));
    if (!fixes.length) return;
    setRetryBusy(true);
    setRetryMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${retryOpen.id}/retry-failed/`, {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Retry failed.'));
      setRetryMsg({ tone: 'success', text: data.message });
      if (data.announcement) setAnnouncements(prev => prev.map(a => a.id === data.announcement.id ? data.announcement : a));
      setTimeout(() => { setRetryOpen(null); loadCredit(); }, 900);
    } catch (e) {
      setRetryMsg({ tone: 'danger', text: e.message });
    } finally { setRetryBusy(false); }
  };

  // ---- SMS Credit top-up -----------------------------------------------------
  const initTopup = async () => {
    setTopupBusy(true);
    setTopupMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/sms-credit/topup/init/`, {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: topupAmount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(extractErrorMessage(data, 'Could not initialise top-up.'));
      
      if (data.inline) {
        if (!window.PaystackPop) {
          throw new Error("Payment gateway is still loading. Please try again in a moment.");
        }
        setTopupData(data);
        const handler = window.PaystackPop.setup({
          key: data.public_key,
          email: data.email,
          amount: data.amount,
          currency: 'GHS',
          ref: data.reference,
          access_code: data.access_code,
          callback: function(response) {
            verifyTopup(response.reference);
          },
          onClose: function() {
            setTopupBusy(false);
          }
        });
        handler.openIframe();
      } else {
        setTopupData(data);
        window.open(data.authorization_url, '_blank');
        setTopupBusy(false);
      }
    } catch (e) {
      setTopupMsg({ tone: 'danger', text: e.message });
      setTopupBusy(false);
    }
  };

  const verifyTopup = async (overrideRef) => {
    const ref = typeof overrideRef === 'string' ? overrideRef : (topupData && topupData.reference);
    if (!ref) return;
    setTopupBusy(true);
    setTopupMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/sms-credit/topup/verify/`, {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: ref }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not verify payment.');
      setTopupMsg({ tone: 'success', text: `GH₵ ${data.amount_topup} credited. New balance: GH₵ ${data.balance}` });
      setTopupData(null);
      loadCredit();
    } catch (e) {
      setTopupMsg({ tone: 'danger', text: e.message });
    } finally { setTopupBusy(false); }
  };

  const balance = parseFloat(credit.balance || '0');
  const costPerSms = parseFloat(credit.cost_per_sms || '0.05');
  const segCount = Math.max(1, Math.ceil((body || '').length / 160));

  return (
    <div className="comm-center">
      {/* 1. Header Row */}
      <header className="comm-header">
        <div className="comm-header-left">
          <h1 className="comm-header-title">Communications Center</h1>
          <p className="comm-header-subtitle">Broadcast announcements to guardians via email and SMS.</p>
        </div>

        <div className="comm-header-right">
          {/* Sender ID Status Chip */}
          <div
            className="comm-senderid-chip"
            onClick={() => setSenderIdModalOpen(true)}
            title="Click to manage or request custom SMS Sender ID"
          >
            <span style={{ fontWeight: 600 }}>Sender ID:</span>
            <strong>{senderIdInfo.current_sender_id}</strong>
            {senderIdInfo.is_default && !senderIdInfo.latest_request && (
              <span className="badge-default">Default</span>
            )}
            {senderIdInfo.latest_request?.status === 'PENDING' && (
              <span className="badge-pending">In Review</span>
            )}
            {senderIdInfo.latest_request?.status === 'SUBMITTED_TO_TELCO' && (
              <span className="badge-telco">At Telco</span>
            )}
            {senderIdInfo.latest_request?.status === 'APPROVED' && (
              <span className="badge-approved">Verified</span>
            )}
            {senderIdInfo.latest_request?.status === 'REJECTED' && (
              <span className="badge-rejected">Action Needed</span>
            )}
          </div>

          <div className="comm-balance-info">
            <span className="comm-balance-label">SMS Balance:</span>
            <strong className="comm-balance-amount">GH₵ {balance.toFixed(2)}</strong>
            <button type="button" className="comm-balance-topup-btn" onClick={() => setTopupOpen(true)}>
              Top up
            </button>
          </div>

          {!isComposeOpen && (
            <button
              type="button"
              className="comm-btn-new"
              onClick={handleOpenCompose}
            >
              <Plus size={15} />
              <span>New announcement</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. On-Demand Compose Panel */}
      {isComposeOpen && (
        <section className="comm-compose-panel">
          <div className="comm-compose-header">
            <div>
              <h2 className="comm-compose-title">New Announcement</h2>
              <p className="comm-compose-sub">Compose message, select delivery channels, and define target audience.</p>
            </div>
            <button type="button" className="comm-compose-close-btn" onClick={resetComposer} title="Close composer">
              <X size={18} />
            </button>
          </div>

          <div className="comm-compose-grid">
            {/* Left: Message content */}
            <div className="comm-compose-left">
              <div className="comm-field">
                <label className="comm-field-label">Announcement Title</label>
                <input
                  type="text"
                  className="comm-input"
                  placeholder="e.g. Outstanding Term Fees Reminder"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                />
              </div>

              <div className="comm-field">
                <div className="comm-field-label-row">
                  <label className="comm-field-label">Message Body</label>
                  <div className="comm-token-helpers">
                    <span className="comm-token-label">Insert:</span>
                    <button
                      type="button"
                      className="comm-token-btn"
                      onClick={() => setBody(b => b + ' {student_name}')}
                      title="Insert student/ward name(s)"
                    >
                      {'{student_name}'}
                    </button>
                    <button
                      type="button"
                      className="comm-token-btn"
                      onClick={() => setBody(b => b + ' {fee_balance}')}
                      title="Insert total amount owed (e.g. GH₵ 450.00)"
                    >
                      {'{fee_balance}'}
                    </button>
                    <button
                      type="button"
                      className="comm-token-btn"
                      onClick={() => setBody(b => b + ' {ward_breakdown}')}
                      title="Insert per-ward balance breakdown"
                    >
                      {'{ward_breakdown}'}
                    </button>
                  </div>
                </div>

                <textarea
                  className="comm-textarea"
                  rows={7}
                  placeholder={'Dear Parent,\n\nThis is a friendly reminder that {student_name} has an outstanding fee balance of {fee_balance}.\nKindly settle before the end of the week.\n\nThank you,\nSchool Administration'}
                  value={body}
                  onChange={e => setBody(e.target.value)}
                />
                <div className="comm-char-count">
                  <span>{body.length} characters</span>
                  <span>·</span>
                  <span>{segCount} SMS segment{segCount !== 1 ? 's' : ''}</span>
                </div>
              </div>
            </div>

            {/* Right: Channels & Audience */}
            <div className="comm-compose-right">
              {/* Delivery Channels */}
              <div className="comm-field">
                <label className="comm-field-label">Delivery Channels</label>
                <div className="comm-channels-row">
                  <label className={`comm-channel-check ${channels.EMAIL ? 'checked' : ''} ${!hasSubscriptionFeature('comm_email') ? 'locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={channels.EMAIL}
                      onChange={() => {
                        if (!channels.EMAIL && !hasSubscriptionFeature('comm_email')) {
                          setUpsellFeature('comm_email');
                          setPremiumUpsellModalOpen(true);
                          return;
                        }
                        setChannels(c => ({ ...c, EMAIL: !c.EMAIL }));
                      }}
                    />
                    <Mail size={14} className="comm-channel-icon" />
                    <span>Email</span>
                    {!hasSubscriptionFeature('comm_email') && <span className="comm-lock-tag">🔒</span>}
                  </label>

                  <label className={`comm-channel-check ${channels.SMS ? 'checked' : ''} ${!hasSubscriptionFeature('comm_sms') ? 'locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={channels.SMS}
                      onChange={() => {
                        if (!channels.SMS && !hasSubscriptionFeature('comm_sms')) {
                          setUpsellFeature('comm_sms');
                          setPremiumUpsellModalOpen(true);
                          return;
                        }
                        setChannels(c => ({ ...c, SMS: !c.SMS }));
                      }}
                    />
                    <MessageSquare size={14} className="comm-channel-icon" />
                    <span>SMS</span>
                    <span className="comm-sms-rate">(GH₵ {(segCount * costPerSms).toFixed(2)}/msg)</span>
                    {!hasSubscriptionFeature('comm_sms') && <span className="comm-lock-tag">🔒</span>}
                  </label>
                </div>
              </div>

              {/* Audience Selection */}
              <div className="comm-field">
                <label className="comm-field-label">Target Audience</label>
                <div className="comm-audience-segments">
                  {[
                    ['ALL_PARENTS', Users, 'Whole School'],
                    ['BY_FORM', GraduationCap, 'Classes'],
                    ['BY_DEPARTMENT', Building2, 'Department'],
                    ['BY_STUDENTS', UserCheck, 'Students'],
                    ['FEE_DEBTORS', Receipt, 'Fee Debtors'],
                  ].map(([key, Icon, lbl]) => (
                    <button
                      key={key}
                      type="button"
                      className={`comm-aud-btn ${audienceType === key ? 'active' : ''}`}
                      onClick={() => handleSelectAudience(key)}
                    >
                      <Icon size={14} />
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>
                {!audienceType && (
                  <p className="comm-audience-required" role="status">
                    Choose an audience explicitly. No recipients are selected by default.
                  </p>
                )}
                {audienceType === 'ALL_PARENTS' && (
                  <p className="comm-audience-warning" role="status">
                    Whole School is selected. Review the resolved recipient count and cost before sending.
                  </p>
                )}

                {/* Scope filters for FEE_DEBTORS */}
                {audienceType === 'FEE_DEBTORS' && (
                  <div className="comm-debtor-scope">
                    {/* Live Count Pill */}
                    <div className="comm-debtor-live-count">
                      {debtorCountLoading ? (
                        <>
                          <Loader2 size={13} className="spin" />
                          <span>Calculating debtor audience…</span>
                        </>
                      ) : debtorCount ? (
                        <span>
                          Targeting <strong>{debtorCount.guardians_count}</strong> guardian{debtorCount.guardians_count !== 1 ? 's' : ''} ({debtorCount.students_count} student{debtorCount.students_count !== 1 ? 's' : ''} owing <strong>GH₵ {debtorCount.total_debt}</strong>)
                        </span>
                      ) : (
                        <span>Targeting guardians whose wards currently owe fees</span>
                      )}
                    </div>

                    {/* Prefilled Template Options Bar */}
                    <div className="comm-debtor-template-bar">
                      <span className="comm-template-hint">Prefilled templates:</span>
                      <button
                        type="button"
                        className="comm-btn-template-pill"
                        onClick={() => {
                          setTitle(FEE_REMINDER_TEMPLATES.standard.title);
                          setBody(FEE_REMINDER_TEMPLATES.standard.body);
                        }}
                        title="Load standard friendly fee reminder template"
                      >
                        Standard Reminder
                      </button>
                      <button
                        type="button"
                        className="comm-btn-template-pill"
                        onClick={() => {
                          setTitle(FEE_REMINDER_TEMPLATES.urgent.title);
                          setBody(FEE_REMINDER_TEMPLATES.urgent.body);
                        }}
                        title="Load urgent itemized notice template"
                      >
                        Urgent Notice
                      </button>
                    </div>

                    <div className="comm-debtor-grid">
                      <div className="comm-field">
                        <label className="comm-field-label">Class Scope (Optional)</label>
                        <select
                          className="comm-input"
                          value={debtorForm}
                          onChange={e => setDebtorForm(e.target.value)}
                        >
                          <option value="">All Classes (School-wide)</option>
                          {forms.map(f => (
                            <option key={f.id} value={f.id}>{f.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="comm-field">
                        <label className="comm-field-label">Min. Amount Owed (GH₵)</label>
                        <input
                          type="number"
                          min="0"
                          step="5"
                          className="comm-input"
                          placeholder="0.00"
                          value={debtorMinBalance}
                          onChange={e => setDebtorMinBalance(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {audienceType === 'BY_FORM' && (
                  <select
                    className="comm-select-multi"
                    multiple
                    value={formsSel}
                    onChange={e => setFormsSel(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                  >
                    {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                )}

                {audienceType === 'BY_DEPARTMENT' && (
                  <select
                    className="comm-select-multi"
                    multiple
                    value={deptsSel}
                    onChange={e => setDeptsSel(Array.from(e.target.selectedOptions, o => Number(o.value)))}
                  >
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                )}

                {audienceType === 'BY_STUDENTS' && (
                  <div className="comm-student-picker">
                    <div className="comm-search-row">
                      <input
                        className="comm-input"
                        placeholder="Search by student name or admission number…"
                        value={studentQuery}
                        onChange={e => setStudentQuery(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); searchStudents(); } }}
                      />
                      <button type="button" className="comm-btn-ghost" onClick={searchStudents} disabled={studentSearching}>
                        {studentSearching ? <Loader2 size={13} className="spin" /> : <Search size={13} />}
                        <span>Find</span>
                      </button>
                    </div>

                    {studentMsg && (
                      <div className={`comm-feedback ${studentMsg.tone}`}>
                        <span>{studentMsg.text}</span>
                      </div>
                    )}

                    {studentResults.length > 0 && (
                      <div className="comm-student-results">
                        {studentResults.map(s => {
                          const on = studentsSel.some(x => x.id === s.id);
                          return (
                            <button key={s.id} type="button" className={`comm-student-item ${on ? 'on' : ''}`} onClick={() => toggleStudent(s)}>
                              <div className="comm-student-meta">
                                <strong>{s.name}</strong> · <span>{s.admission_number || '—'} ({s.form || 'Class'})</span>
                              </div>
                              <div className="comm-student-guardian">{s.guardian_name || 'Guardian'} ({s.guardian_phone || 'No phone'})</div>
                              {on && <CheckCircle2 size={14} className="comm-student-check" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {studentsSel.length > 0 && (
                      <div className="comm-student-tags">
                        <span className="comm-student-count">{studentsSel.length} selected:</span>
                        {studentsSel.map(s => (
                          <span key={s.id} className="comm-student-chip">
                            {s.name}
                            <button type="button" onClick={() => toggleStudent(s)}><X size={11} /></button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Feedback messages */}
              {composeMsg && (
                <div className={`comm-feedback ${composeMsg.tone}`}>
                  <span>{composeMsg.text}</span>
                </div>
              )}
            </div>
          </div>

          {/* Composer Footer Actions */}
          <div className="comm-compose-footer">
            <div className="comm-footer-left">
              <button type="button" className="comm-btn-ghost" onClick={resetComposer} disabled={composeBusy}>
                Cancel
              </button>
              <button type="button" className="comm-btn-ghost" onClick={runPreview} disabled={composeBusy}>
                {composeBusy ? <Loader2 size={13} className="spin" /> : <Globe size={13} />}
                <span>Quick Audience Check</span>
              </button>
            </div>

            <div className="comm-footer-right">
              <button type="button" className="comm-btn-ghost" onClick={saveDraft} disabled={composeBusy}>
                Save as Draft
              </button>
              <button type="button" className="comm-btn-primary" onClick={initiateSendWithPreview} disabled={composeBusy}>
                {composeBusy ? <Loader2 size={14} className="spin" /> : <Eye size={14} />}
                <span>Preview & Send</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3. Filter & Search Toolbar */}
      <div className="comm-toolbar">
        <div className="comm-search-box">
          <Search size={14} className="comm-search-icon" />
          <input
            type="text"
            className="comm-search-input"
            placeholder="Search announcements by title or author..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button type="button" className="comm-search-clear" onClick={() => setSearchTerm('')}>
              <X size={13} />
            </button>
          )}
        </div>

        <div className="comm-filter-group">
          <div className="comm-status-filters">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'SENT', label: 'Sent' },
              { id: 'SENDING', label: 'Sending' },
              { id: 'DRAFT', label: 'Draft' },
              { id: 'FAILED', label: 'Failed' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                className={`comm-filter-tab ${statusFilter === tab.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="comm-btn-refresh"
            onClick={loadAnnouncements}
            disabled={annLoading}
            title="Refresh announcements list"
          >
            <RefreshCw size={13} className={annLoading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* 4. History Table */}
      <div className="comm-table-container">
        {annLoading && announcements.length === 0 ? (
          <div className="comm-table-empty">
            <Loader2 className="spin" size={20} />
            <span>Loading announcements…</span>
          </div>
        ) : filteredAnnouncements.length === 0 ? (
          <div className="comm-table-empty">
            <span>{searchTerm || statusFilter !== 'ALL' ? 'No announcements match your filter.' : 'No announcements sent yet.'}</span>
            {!isComposeOpen && (
              <button type="button" className="comm-btn-ghost-sm" onClick={handleOpenCompose}>
                + Create new announcement
              </button>
            )}
          </div>
        ) : (
          <table className="comm-table">
            <thead>
              <tr>
                <th className="th-ann">Announcement</th>
                <th className="th-aud">Sent to</th>
                <th className="th-del">Delivered</th>
                <th className="th-st">Status</th>
                <th className="th-act">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAnnouncements.map(ann => {
                const st = STATUS_META[ann.status] || STATUS_META.DRAFT;
                const formattedDate = new Date(ann.created_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                });

                let audienceText = 'Audience';
                if (ann.audience_type === 'ALL_PARENTS') {
                  audienceText = 'Whole School';
                } else if (ann.audience_type === 'BY_FORM') {
                  audienceText = (ann.audience_forms_detail || []).map(f => f.name).join(', ') || 'Classes';
                } else if (ann.audience_type === 'BY_DEPARTMENT') {
                  audienceText = (ann.audience_departments_detail || []).map(d => d.name).join(', ') || 'Department';
                } else if (ann.audience_type === 'BY_STUDENTS') {
                  const sCount = (ann.audience_students_detail || []).length || ann.total_recipients || 1;
                  audienceText = `${sCount} student${sCount !== 1 ? 's' : ''}`;
                } else if (ann.audience_type === 'FEE_DEBTORS') {
                  const targetForm = ann.debtor_form_name ? ann.debtor_form_name : 'All Classes';
                  const minAmt = parseFloat(ann.debtor_min_balance || 0);
                  audienceText = `Fee Debtors · ${targetForm}${minAmt > 0 ? ` (≥ GH₵ ${minAmt.toFixed(2)})` : ''}`;
                }

                return (
                  <tr key={ann.id} className="comm-table-row">
                    {/* Announcement: Title + Date */}
                    <td className="td-ann">
                      <div className="comm-ann-title">{ann.title}</div>
                      <div className="comm-ann-date">
                        {formattedDate} · {ann.created_by_name || 'Staff'}
                      </div>
                    </td>

                    {/* Sent to */}
                    <td className="td-aud">
                      <span className="comm-aud-text">{audienceText}</span>
                    </td>

                    {/* Delivered: Channels + Counts */}
                    <td className="td-del">
                      <div className="comm-delivered-cell">
                        <div className="comm-channel-icons">
                          {(ann.channels || []).includes('EMAIL') && (
                            <Mail size={13} className="comm-ch-icon" title="Email broadcast" />
                          )}
                          {(ann.channels || []).includes('SMS') && (
                            <MessageSquare size={13} className="comm-ch-icon" title="SMS broadcast" />
                          )}
                        </div>
                        <span className="comm-del-count">
                          {ann.total_delivered > 0
                            ? `${ann.total_delivered} / ${ann.total_dispatched || ann.total_recipients} delivered`
                            : ann.total_dispatched > 0
                              ? `${ann.total_dispatched} / ${ann.total_recipients || ann.total_dispatched} sent`
                              : `${ann.total_delivered || 0} / ${ann.total_recipients || 0}`}
                        </span>
                        {ann.total_failed > 0 && (
                          <span className="comm-del-failed">({ann.total_failed} failed)</span>
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="td-st">
                      <span className={`comm-status-badge status-${st.tone}`}>
                        {st.label}
                      </span>
                    </td>

                    {/* Action */}
                    <td className="td-act">
                      <div className="comm-row-actions">
                        {ann.status === 'DRAFT' && (
                          <button
                            type="button"
                            className="comm-btn-action"
                            onClick={() => initiateExistingSendWithPreview(ann)}
                            disabled={annActionId === ann.id}
                            title="Preview broadcast before sending"
                          >
                            {annActionId === ann.id ? <Loader2 size={12} className="spin" /> : <Send size={12} />}
                            <span>Send</span>
                          </button>
                        )}

                        {ann.status === 'SENDING' && (
                          <button
                            type="button"
                            className="comm-btn-action"
                            onClick={() => processBatches(ann.id, false)}
                            disabled={annActionId === ann.id}
                          >
                            {annActionId === ann.id ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
                            <span>Resume</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="comm-btn-action"
                          onClick={() => openDelivery(ann)}
                        >
                          <Eye size={12} />
                          <span>Report</span>
                        </button>

                        {(ann.status === 'PARTIALLY_SENT' || ann.status === 'FAILED') && ann.total_failed > 0 && (
                          <button
                            type="button"
                            className="comm-btn-action"
                            onClick={() => openRetry(ann)}
                          >
                            <RotateCcw size={12} />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* 5. Send Preview & Confirmation Modal */}
      {confirmSendModal && (
        <div
          className="comm-overlay"
          role="presentation"
          onClick={() => !confirmSendBusy && setConfirmSendModal(null)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !confirmSendBusy) setConfirmSendModal(null);
            if (event.key !== 'Tab') return;
            const controls = confirmSendModalRef.current?.querySelectorAll(
              'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
            );
            if (!controls?.length) return;
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          <div
            ref={confirmSendModalRef}
            className="comm-modal comm-modal-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="broadcast-confirm-title"
            aria-describedby="broadcast-confirm-description"
            tabIndex={-1}
            onClick={e => e.stopPropagation()}
          >
            <div className="comm-modal-head">
              <h3 id="broadcast-confirm-title">Broadcast Preview & Confirmation</h3>
              <button
                className="comm-modal-x"
                onClick={() => !confirmSendBusy && setConfirmSendModal(null)}
                disabled={confirmSendBusy}
                aria-label="Close broadcast confirmation"
              >
                <X size={18} />
              </button>
            </div>
            <p id="broadcast-confirm-description" className="comm-modal-sub">
              Review your broadcast scope, estimated cost, and a personalized sample before dispatching.
            </p>

            {/* Scope & Cost Summary Grid */}
            <div className="comm-confirm-metrics">
              <div className="comm-metric-card">
                <span className="comm-metric-label">Target Audience</span>
                <strong className="comm-metric-val">
                  {confirmSendModal.audienceType === 'ALL_PARENTS'
                    ? 'Whole School'
                    : confirmSendModal.audienceType === 'FEE_DEBTORS'
                      ? 'Fee Debtors'
                      : confirmSendModal.audienceType === 'BY_FORM'
                        ? 'Classes'
                        : confirmSendModal.audienceType === 'BY_DEPARTMENT'
                          ? 'Department'
                          : 'Selected Students'}
                </strong>
                <span className="comm-metric-sub">{confirmSendModal.previewData.total} guardians resolved</span>
              </div>

              <div className="comm-metric-card">
                <span className="comm-metric-label">Delivery Channels</span>
                <div className="comm-confirm-channels">
                  {(confirmSendModal.channels || []).includes('EMAIL') && (
                    <span className="comm-channel-pill"><Mail size={12} /> {confirmSendModal.previewData.emails} Email</span>
                  )}
                  {(confirmSendModal.channels || []).includes('SMS') && (
                    <span className="comm-channel-pill"><MessageSquare size={12} /> {confirmSendModal.previewData.sms} SMS</span>
                  )}
                </div>
                <span className="comm-metric-sub">Deduplicated per parent</span>
              </div>

              {(confirmSendModal.channels || []).includes('SMS') && (
                <div className="comm-metric-card">
                  <span className="comm-metric-label">Estimated SMS Cost</span>
                  <strong className="comm-metric-val">
                    GH₵ {parseFloat(confirmSendModal.previewData.sms_cost_estimated || 0).toFixed(2)}
                  </strong>
                  <span className="comm-metric-sub">Balance: GH₵ {balance.toFixed(2)}</span>
                </div>
              )}
            </div>

            {/* Low Balance Warning */}
            {(confirmSendModal.channels || []).includes('SMS') &&
              parseFloat(confirmSendModal.previewData.sms_cost_estimated || 0) > balance && (
                <div className="comm-warning-banner">
                  <ShieldAlert size={16} />
                  <div>
                    <strong>Insufficient SMS Credit:</strong> Your balance (GH₵ {balance.toFixed(2)}) is less than the estimated cost (GH₵ {parseFloat(confirmSendModal.previewData.sms_cost_estimated || 0).toFixed(2)}).
                    <button
                      type="button"
                      className="comm-warning-topup-link"
                      onClick={() => {
                        setConfirmSendModal(null);
                        setTopupOpen(true);
                      }}
                    >
                      Top up now
                    </button>
                  </div>
                </div>
            )}

            {/* Rendered Sample Preview Box */}
            <div className="comm-sample-box">
              <div className="comm-sample-header">
                <span className="comm-sample-badge">Sample Personalized Preview</span>
                {confirmSendModal.previewData.sample_recipient && (
                  <span className="comm-sample-recipient">
                    Target: <strong>{confirmSendModal.previewData.sample_recipient.name}</strong> ({confirmSendModal.previewData.sample_recipient.phone || confirmSendModal.previewData.sample_recipient.email})
                  </span>
                )}
              </div>
              <div className="comm-sample-content">
                <div className="comm-sample-subject">Subject: {confirmSendModal.title}</div>
                <div className="comm-sample-body">
                  {confirmSendModal.previewData.sample_rendered || confirmSendModal.body}
                </div>
              </div>
            </div>

            {confirmSendError && (
              <div className="comm-feedback danger">
                <span>{confirmSendError}</span>
              </div>
            )}

            {confirmSendModal.audienceType === 'ALL_PARENTS' && (
              <label className="comm-broadcast-acknowledgement">
                <input
                  type="checkbox"
                  checked={broadBroadcastAcknowledged}
                  onChange={(event) => setBroadBroadcastAcknowledged(event.target.checked)}
                  disabled={confirmSendBusy}
                />
                <span>
                  I reviewed this Whole School audience, all delivery channels, and the estimated cost.
                </span>
              </label>
            )}

            <div className="comm-modal-actions">
              <button
                type="button"
                ref={confirmSendBackRef}
                className="comm-btn-ghost"
                onClick={() => setConfirmSendModal(null)}
                disabled={confirmSendBusy}
              >
                Back to Edit
              </button>
              <button
                type="button"
                className="comm-btn-primary"
                onClick={executeSend}
                disabled={
                  confirmSendBusy ||
                  confirmSendModal.previewData.total === 0 ||
                  (confirmSendModal.audienceType === 'ALL_PARENTS' && !broadBroadcastAcknowledged) ||
                  ((confirmSendModal.channels || []).includes('SMS') &&
                    parseFloat(confirmSendModal.previewData.sms_cost_estimated || 0) > balance)
                }
              >
                {confirmSendBusy ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                <span>Confirm & Send Broadcast</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Top-up modal */}
      {topupOpen && (
        <div className="comm-overlay" onClick={() => setTopupOpen(false)}>
          <div className="comm-modal" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <h3>Top up SMS Credit</h3>
              <button className="comm-modal-x" onClick={() => setTopupOpen(false)}><X size={18} /></button>
            </div>
            <p className="comm-modal-sub">
              Pay Genesis OS securely via Paystack. Credit is applied to your school's SMS balance instantly after payment.
            </p>
            <label className="comm-field-label">Amount (GH₵)</label>
            <input
              className="comm-input"
              type="number" min="5" step="5"
              value={topupAmount}
              onChange={e => setTopupAmount(e.target.value)}
              disabled={!!topupData}
            />
            {!topupData && (
              <p className="comm-hint">
                Current balance GH₵ {balance.toFixed(2)} · ~{(balance / (costPerSms || 0.05)).toFixed(0)} SMS remaining.
              </p>
            )}
            {topupData && (
              <div className="comm-preview-box">
                <Globe size={14} />
                <span>Paystack checkout opened in a new tab. Complete the payment, then click "I've Paid".</span>
              </div>
            )}
            {topupMsg && (
              <div className={`comm-feedback ${topupMsg.tone}`}>
                <span>{topupMsg.text}</span>
              </div>
            )}
            <div className="comm-modal-actions">
              <button className="comm-btn-ghost" onClick={() => setTopupOpen(false)}>Cancel</button>
              {!topupData ? (
                <button className="comm-btn-primary" onClick={initTopup} disabled={topupBusy}>
                  {topupBusy ? <Loader2 size={14} className="spin" /> : null} Pay with Paystack
                </button>
              ) : (
                <button className="comm-btn-primary" onClick={verifyTopup} disabled={topupBusy}>
                  {topupBusy ? <Loader2 size={14} className="spin" /> : null} I've Paid — Verify
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. Delivery report modal */}
      {deliverOpen && (
        <div className="comm-overlay" onClick={() => setDeliverOpen(null)}>
          <div className="comm-modal comm-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <div className="comm-modal-title-box">
                <h3>Delivery Report — {deliverOpen.title}</h3>
                <span className="comm-modal-sub">
                  {deliverOpen.total_delivered || 0} confirmed delivered · {deliverOpen.total_dispatched || 0} dispatched · {deliverOpen.total_failed || 0} failed
                </span>
              </div>
              <div className="comm-modal-head-actions">
                <button
                  type="button"
                  className="comm-btn-sync"
                  onClick={handleSyncStatus}
                  disabled={syncingStatus}
                  title="Query SMS gateway for carrier delivery receipts"
                >
                  <RefreshCw size={12} className={syncingStatus ? "spin" : ""} />
                  <span>{syncingStatus ? "Checking Gateway..." : "Sync Delivery Status"}</span>
                </button>
                <button className="comm-modal-x" onClick={() => setDeliverOpen(null)}><X size={18} /></button>
              </div>
            </div>
            {dispatches.length === 0 ? (
              <div className="comm-table-empty"><Loader2 className="spin" size={18} /> Loading delivery records…</div>
            ) : (
              <div className="comm-report-table-wrap">
                <table className="comm-table">
                  <thead>
                    <tr>
                      <th>Recipient</th>
                      <th>Student / Wards</th>
                      <th>Channel</th>
                      <th>Status</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dispatches.map(d => (
                      <tr key={d.id}>
                        <td>{d.recipient_name}</td>
                        <td className="comm-dim-text">{d.student_name}</td>
                        <td>
                          <span className="comm-ch-tag">
                            {d.channel === 'SMS' ? <MessageSquare size={11} /> : <Mail size={11} />}
                            {d.channel}
                          </span>
                        </td>
                        <td>
                          <span className={`comm-status-badge status-${d.status === 'DELIVERED' ? 'sent' : d.status === 'SENT' ? 'sending' : (d.status === 'FAILED' || d.status === 'BOUNCED') ? 'failed' : 'draft'}`}>
                            {d.status}
                          </span>
                        </td>
                        <td className="comm-dim-text">{d.error_message || (d.sent_at ? new Date(d.sent_at).toLocaleTimeString() : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. Retry modal */}
      {retryOpen && (
        <div className="comm-overlay" onClick={() => setRetryOpen(null)}>
          <div className="comm-modal comm-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <h3>Retry Failed Dispatches — {retryOpen.title}</h3>
              <button className="comm-modal-x" onClick={() => setRetryOpen(null)}><X size={18} /></button>
            </div>
            <p className="comm-modal-sub">Correct the contact details below and resend to only the failed recipients.</p>
            {Object.keys(retryFixes).length === 0 ? (
              <div className="comm-table-empty"><Loader2 className="spin" size={18} /> Loading failed deliveries…</div>
            ) : (
              <div className="comm-retry-list">
                {Object.entries(retryFixes).map(([id, fix]) => (
                  <div key={id} className="comm-retry-row">
                    <input
                      className="comm-input"
                      placeholder="Phone (+233…)"
                      value={fix.recipient_phone}
                      onChange={e => setRetryFixes(f => ({ ...f, [id]: { ...f[id], recipient_phone: e.target.value } }))}
                    />
                    <input
                      className="comm-input"
                      placeholder="Email"
                      value={fix.recipient_email}
                      onChange={e => setRetryFixes(f => ({ ...f, [id]: { ...f[id], recipient_email: e.target.value } }))}
                    />
                  </div>
                ))}
              </div>
            )}
            {retryMsg && (
              <div className={`comm-feedback ${retryMsg.tone}`}>
                <span>{retryMsg.text}</span>
              </div>
            )}
            <div className="comm-modal-actions">
              <button className="comm-btn-ghost" onClick={() => setRetryOpen(null)}>Cancel</button>
              <button className="comm-btn-primary" onClick={submitRetry} disabled={retryBusy}>
                {retryBusy ? <Loader2 size={14} className="spin" /> : <RotateCcw size={14} />}
                <span>Resend Failed</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Paywall Modal */}
      <PremiumModal
        isOpen={premiumUpsellModalOpen}
        onClose={() => setPremiumUpsellModalOpen(false)}
        title={upsellFeature === 'comm_email' ? "Upgrade to Core Plan" : "Upgrade to Convenience Plan"}
        size="medium"
        closeOnOverlayClick={true}
        footer={(
          <div className="u-flex u-justify-end u-gap-2">
            <button
              className="btn-premium"
              onClick={() => setPremiumUpsellModalOpen(false)}
              type="button"
            >
              Close
            </button>
          </div>
        )}
      >
        <div className="u-flex u-flex-col u-gap-2">
          {upsellFeature === 'comm_email' ? (
            <>
              <p>
                The <strong>Bulk Email Broadcasting</strong> feature is not included in your current subscription plan.
              </p>
              <p>
                Please contact your school administrator to upgrade to the <strong>Core</strong>, <strong>Convenience</strong>, or <strong>Super Intelligence</strong> package.
              </p>
            </>
          ) : (
            <>
              <p>
                The <strong>Direct SMS Blasting</strong> feature is not included in your current subscription plan.
              </p>
              <p>
                Please contact your school administrator to upgrade to the <strong>Convenience</strong> or <strong>Super Intelligence</strong> package.
              </p>
            </>
          )}
        </div>
      </PremiumModal>

      {/* 8. Custom SMS Sender ID Request Modal */}
      <SenderIdModal
        isOpen={senderIdModalOpen}
        onClose={() => setSenderIdModalOpen(false)}
        currentSenderId={senderIdInfo.current_sender_id}
        latestRequest={senderIdInfo.latest_request}
        onStatusUpdated={loadSenderIdStatus}
      />
    </div>
  );
}
