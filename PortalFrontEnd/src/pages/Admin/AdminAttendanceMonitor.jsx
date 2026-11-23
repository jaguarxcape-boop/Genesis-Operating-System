import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { 
  Users, 
  Calendar, 
  Search, 
  Send, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Filter, 
  RefreshCw, 
  ArrowLeft,
  ChevronLeft,
  Phone,
  Mail,
  ShieldCheck,
  UserCheck,
  Activity,
  MessageSquare,
  MessageCircle,
  PhoneCall,
  Edit3,
  RotateCcw,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { getAttendanceReview, dispatchAttendanceSMS, overrideStudentAttendance } from '../../api/admin/attendance';
import { getForms } from '../../api/admin/academics';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';
import './AdminAttendanceMonitor.css';

// All statuses available for parent notifications
const ALL_STATUSES = ['ABSENT', 'LATE', 'PRESENT', 'EXCUSED'];

export default function AdminAttendanceMonitor() {
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedForm, setSelectedForm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [smsFilter, setSmsFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedCardIds, setExpandedCardIds] = useState(() => new Set());

  const toggleCardCollapse = (cardId) => {
    setExpandedCardIds(prev => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const expandAllCards = () => {
    setExpandedCardIds(new Set(records.map((r, i) => r.id || `idx-${i}`)));
  };

  const collapseAllCards = () => {
    setExpandedCardIds(new Set());
  };

  // Quick date navigation helpers
  const handleDateStep = (deltaDays) => {
    const current = new Date(selectedDate);
    if (isNaN(current.getTime())) return;
    current.setDate(current.getDate() + deltaDays);
    const newDateStr = current.toISOString().split('T')[0];
    setSelectedDate(newDateStr);
  };

  const activeFiltersCount = (selectedForm ? 1 : 0) + (statusFilter ? 1 : 0) + (smsFilter ? 1 : 0);

  // Operations & Health Insights States
  const [insights, setInsights] = useState(null);
  const [registerStatus, setRegisterStatus] = useState({ submitted: [], pending: [] });
  const [packageCaps, setPackageCaps] = useState({ has_sms: false, has_email: false });

  // Subscription Feature Checks
  const hasSubscriptionFeature = useAuthStore(state => state.hasSubscriptionFeature);
  const isSmsSupported = hasSubscriptionFeature('attendance_notification_sms') || hasSubscriptionFeature('attendance_sms') || hasSubscriptionFeature('comm_sms') || packageCaps.has_sms;
  const isEmailSupported = hasSubscriptionFeature('attendance_notification_email') || hasSubscriptionFeature('attendance_email') || hasSubscriptionFeature('comm_email') || packageCaps.has_email;

  // Interactive Notify Parents Staged Modal States
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1); // 1 = Channel & Statuses, 2 = Review Addresses
  const [selectedChannel, setSelectedChannel] = useState('SMS'); // 'SMS' or 'EMAIL'
  const [dispatchMode, setDispatchMode] = useState('PENDING_ONLY'); // 'PENDING_ONLY' or 'INCLUDE_RESEND'
  const [modalStatuses, setModalStatuses] = useState(() => new Set(ALL_STATUSES));
  const [selectedStudentIds, setSelectedStudentIds] = useState(() => new Set());
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewFilter, setReviewFilter] = useState('ALL'); // 'ALL', 'PENDING', 'SENT', 'VALID', 'MISSING'
  const [singleDispatchingId, setSingleDispatchingId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [error, setError] = useState(null);

  const user = useAuthStore(state => state.user);
  const schoolName = user?.school_name || 'Genesis School';

  // Attendance Status Override Modal States
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [targetRecord, setTargetRecord] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState('PRESENT');
  const [overrideRemark, setOverrideRemark] = useState('');
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);

  const getWhatsAppUrl = (phone, studentName, status) => {
    if (!phone) return null;
    let clean = phone.replace(/[^0-9]/g, '');
    if (!clean) return null;
    if (clean.startsWith('0') && clean.length === 10) {
      clean = '233' + clean.slice(1);
    }
    const statusText = status === 'ABSENT' ? 'absent' : status === 'LATE' ? 'late' : status === 'EXCUSED' ? 'excused' : 'present';
    const msg = encodeURIComponent(
      `Hello, this is regarding ${studentName}'s attendance today at ${schoolName}. Status recorded: ${statusText}.`
    );
    return `https://wa.me/${clean}?text=${msg}`;
  };

  const getCleanPhone = (phone) => {
    if (!phone) return null;
    const clean = phone.replace(/[^0-9+]/g, '');
    return clean || null;
  };

  const handleOpenOverrideModal = (rec) => {
    setTargetRecord(rec);
    setOverrideStatus(rec.status || 'PRESENT');
    setOverrideRemark(rec.remark || '');
    setOverrideModalOpen(true);
  };

  const handleSaveOverride = async () => {
    if (!targetRecord) return;
    try {
      setOverrideSubmitting(true);
      await overrideStudentAttendance({
        record_id: targetRecord.id,
        status: overrideStatus,
        remark: overrideRemark
      });

      // Optimistically update the record in local state
      setRecords(prev => prev.map(r => {
        if (r.id === targetRecord.id) {
          return {
            ...r,
            status: overrideStatus,
            remark: overrideRemark
          };
        }
        return r;
      }));

      Swal.fire({
        icon: 'success',
        title: 'Status Updated',
        text: `Attendance for ${targetRecord.student_name} updated to ${overrideStatus}.`,
        confirmButtonColor: '#0284c7',
        timer: 1800
      });

      setOverrideModalOpen(false);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Override Failed',
        text: err?.data?.detail || err?.message || 'Failed to override attendance status.',
        confirmButtonColor: '#ef4444'
      });
    } finally {
      setOverrideSubmitting(false);
    }
  };

  const handleSingleStudentDispatch = async (rec) => {
    if (!isSmsSupported && !isEmailSupported) {
      Swal.fire({
        icon: 'warning',
        title: 'Communication Plan Required',
        html: 'Automated parent notifications (SMS & Email) are not enabled in your current subscription plan.<br/><br/>Please upgrade your school subscription to unlock automated attendance alerts.',
        confirmButtonText: 'View Billing Plans',
        confirmButtonColor: '#0284c7',
        showCancelButton: true
      }).then(res => {
        if (res.isConfirmed) navigate(PATHS.ADMIN.BILLING);
      });
      return;
    }

    const channel = isSmsSupported ? 'SMS' : 'EMAIL';
    const channelLabel = channel === 'SMS' ? 'SMS' : 'Email';
    const contactInfo = channel === 'SMS' ? rec.guardian_phone : rec.guardian_email;

    if (!contactInfo) {
      Swal.fire({
        icon: 'info',
        title: `No ${channelLabel} Contact`,
        text: `No guardian ${channelLabel.toLowerCase()} is recorded for ${rec.student_name}.`,
        confirmButtonColor: '#0284c7'
      });
      return;
    }

    const isResend = Boolean(rec.sms_sent);

    const result = await Swal.fire({
      title: isResend ? 'Resend Attendance Alert?' : 'Send Attendance Alert?',
      html: `Dispatch <strong>${channelLabel}</strong> notice for <strong>${rec.student_name}</strong> to <code>${contactInfo}</code>?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: isResend ? 'Yes, Resend Alert' : 'Yes, Send Alert',
      confirmButtonColor: '#0284c7',
      cancelButtonColor: '#64748b'
    });

    if (!result.isConfirmed) return;

    try {
      setSingleDispatchingId(rec.id);
      const res = await dispatchAttendanceSMS({
        date: selectedDate,
        student_ids: [rec.student_id],
        channels: [channel],
        resend: true
      });

      if (res?.dispatched_count > 0 || res?.message?.includes('dispatched')) {
        setRecords(prev => prev.map(r => r.id === rec.id ? { ...r, sms_sent: true } : r));
        Swal.fire({
          icon: 'success',
          title: 'Alert Dispatched',
          text: `Notification dispatched successfully to ${contactInfo}.`,
          confirmButtonColor: '#0284c7',
          timer: 2000
        });
      } else {
        Swal.fire({
          icon: 'warning',
          title: 'Dispatch Result',
          text: res?.message || 'Message could not be dispatched.',
          confirmButtonColor: '#0284c7'
        });
      }
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Dispatch Failed',
        text: err?.data?.detail || err?.message || 'Failed to dispatch alert.',
        confirmButtonColor: '#ef4444'
      });
    } finally {
      setSingleDispatchingId(null);
    }
  };


  // Load Forms for filter
  useEffect(() => {
    async function loadForms() {
      try {
        const data = await getForms();
        const fList = data?.results || (Array.isArray(data) ? data : []);
        setForms(fList);
      } catch (err) {
        console.error('Failed to load forms:', err);
      }
    }
    loadForms();
  }, []);

  // Fetch Attendance Review Records
  const fetchRecords = useCallback(async (date) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAttendanceReview({ date });
      setRecords(data.records || []);
      setInsights(data.insights || null);
      if (data.package_capabilities) {
        setPackageCaps(data.package_capabilities);
      }
      setRegisterStatus(data.register_status || { submitted: [], pending: [] });
    } catch (err) {
      console.error('Failed to fetch attendance review:', err);
      setError(err?.data?.detail || err?.message || 'Failed to load attendance records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecords(selectedDate);
  }, [selectedDate, fetchRecords]);

  // Debounce Search Query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Derived Filtered List (for the table view)
  const filteredRecords = useMemo(() => {
    return records.filter(rec => {
      if (selectedForm && rec.form_name !== selectedForm) return false;
      if (statusFilter && rec.status !== statusFilter) return false;
      if (smsFilter === 'SENT' && !rec.sms_sent) return false;
      if (smsFilter === 'PENDING' && rec.sms_sent) return false;
      if (debouncedSearchQuery) {
        const q = debouncedSearchQuery.toLowerCase();
        const matchName = rec.student_name?.toLowerCase().includes(q);
        const matchAdm = rec.admission_number?.toLowerCase().includes(q);
        const matchForm = rec.form_name?.toLowerCase().includes(q);
        if (!matchName && !matchAdm && !matchForm) return false;
      }
      return true;
    });
  }, [records, selectedForm, statusFilter, smsFilter, debouncedSearchQuery]);

  // KPI metrics based on filtered records and expected turnout
  const metrics = useMemo(() => {
    const present = filteredRecords.filter(r => r.status === 'PRESENT').length;
    const absent = filteredRecords.filter(r => r.status === 'ABSENT').length;
    const late = filteredRecords.filter(r => r.status === 'LATE').length;
    const excused = filteredRecords.filter(r => r.status === 'EXCUSED' || r.status === 'MEDICAL').length;
    const smsPending = filteredRecords.filter(r => !r.sms_sent).length;
    const smsSent = filteredRecords.filter(r => r.sms_sent).length;
    const totalMarked = filteredRecords.length;

    // Expected turnout: active students in school (or marked students when filtered by a specific form)
    const expectedTotal = selectedForm ? totalMarked : (insights?.total_active_students || totalMarked);
    const unmarked = Math.max(0, expectedTotal - totalMarked);
    
    // Health score: (Present + Late) / Expected Total * 100
    const healthRate = expectedTotal > 0 ? (((present + late) / expectedTotal) * 100).toFixed(1) : '0.0';

    return { 
      present, 
      absent, 
      late, 
      excused, 
      smsPending, 
      smsSent, 
      total: totalMarked, 
      expectedTotal, 
      unmarked,
      rate: healthRate 
    };
  }, [filteredRecords, insights, selectedForm]);

  // Total pending across the whole dataset (unfiltered) for the top button
  const totalSchoolPending = useMemo(() => {
    return records.filter(r => !r.sms_sent && (r.status === 'ABSENT' || r.status === 'LATE' || r.status === 'PRESENT' || r.status === 'EXCUSED')).length;
  }, [records]);

  // All eligible records based on selected statuses, form, and dispatch mode
  const eligibleModalRecords = useMemo(() => {
    return records.filter(r => {
      if (!modalStatuses.has(r.status)) return false;
      if (selectedForm && r.form_name !== selectedForm) return false;
      if (dispatchMode === 'PENDING_ONLY' && r.sms_sent) return false;
      return true;
    });
  }, [records, modalStatuses, selectedForm, dispatchMode]);

  // Initialize selectedStudentIds when opening modal or changing statuses/channel
  const handleOpenNotifyModal = (mode = 'PENDING_ONLY') => {
    setDispatchMode(mode);
    if (!isSmsSupported && !isEmailSupported) {
      Swal.fire({
        icon: 'warning',
        title: 'Communication Plan Required',
        html: 'Automated parent notifications (SMS & Email) are not enabled in your current subscription plan.<br/><br/>Please upgrade your school subscription to unlock automated attendance alerts.',
        confirmButtonText: 'View Billing Plans',
        confirmButtonColor: '#0284c7',
        showCancelButton: true
      }).then(res => {
        if (res.isConfirmed) navigate(PATHS.ADMIN.BILLING);
      });
      return;
    }

    setModalStep(1);
    setModalStatuses(new Set(ALL_STATUSES));
    setReviewSearch('');
    setReviewFilter('ALL');
    
    // Auto-select supported channel
    if (!isSmsSupported && isEmailSupported) {
      setSelectedChannel('EMAIL');
    } else {
      setSelectedChannel('SMS');
    }

    setNotifyModalOpen(true);
  };

  const handleProceedToReview = () => {
    // Select all eligible records that have a valid (and verified for email) address
    const validIds = new Set();
    eligibleModalRecords.forEach(r => {
      if (selectedChannel === 'SMS') {
        if (Boolean(r.guardian_phone && r.guardian_phone.trim())) {
          validIds.add(r.student_id);
        }
      } else {
        // Email requires both address and is_guardian_email_verified === true
        if (Boolean(r.guardian_email && r.guardian_email.trim()) && r.is_guardian_email_verified) {
          validIds.add(r.student_id);
        }
      }
    });
    setSelectedStudentIds(validIds);
    setModalStep(2);
  };

  const toggleModalStatus = (st) => {
    setModalStatuses(prev => {
      const next = new Set(prev);
      if (next.has(st)) {
        next.delete(st);
      } else {
        next.add(st);
      }
      return next;
    });
  };

  const toggleStudentSelection = (studentId) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const selectOnlyPendingInReview = () => {
    const validIds = new Set();
    eligibleModalRecords.forEach(r => {
      if (r.sms_sent) return;
      if (selectedChannel === 'SMS') {
        if (Boolean(r.guardian_phone && r.guardian_phone.trim())) {
          validIds.add(r.student_id);
        }
      } else {
        if (Boolean(r.guardian_email && r.guardian_email.trim()) && r.is_guardian_email_verified) {
          validIds.add(r.student_id);
        }
      }
    });
    setSelectedStudentIds(validIds);
  };

  const selectAllValidInReview = () => {
    const validIds = new Set();
    eligibleModalRecords.forEach(r => {
      if (r.sms_sent) return;
      if (selectedChannel === 'SMS') {
        if (Boolean(r.guardian_phone && r.guardian_phone.trim())) {
          validIds.add(r.student_id);
        }
      } else {
        if (Boolean(r.guardian_email && r.guardian_email.trim()) && r.is_guardian_email_verified) {
          validIds.add(r.student_id);
        }
      }
    });
    setSelectedStudentIds(validIds);
  };

  const deselectAllInReview = () => {
    setSelectedStudentIds(new Set());
  };

  // Filtered review list inside Step 2
  const reviewFilteredRecords = useMemo(() => {
    return eligibleModalRecords.filter(r => {
      const address = selectedChannel === 'SMS' ? (r.guardian_phone || '') : (r.guardian_email || '');
      const hasAddress = Boolean(address.trim());
      const isVerified = selectedChannel === 'EMAIL' ? Boolean(r.is_guardian_email_verified) : true;

      if (reviewFilter === 'PENDING' && r.sms_sent) return false;
      if (reviewFilter === 'SENT' && !r.sms_sent) return false;

      if (reviewFilter === 'VALID') {
        if (selectedChannel === 'EMAIL') {
          if (!hasAddress || !isVerified) return false;
        } else {
          if (!hasAddress) return false;
        }
      }
      if (reviewFilter === 'UNVERIFIED' && selectedChannel === 'EMAIL') {
        if (!hasAddress || isVerified) return false;
      }
      if (reviewFilter === 'MISSING' && hasAddress) return false;

      if (reviewSearch.trim()) {
        const q = reviewSearch.toLowerCase();
        const matchName = r.student_name?.toLowerCase().includes(q);
        const matchAdm = r.admission_number?.toLowerCase().includes(q);
        const matchForm = r.form_name?.toLowerCase().includes(q);
        const matchAddress = address.toLowerCase().includes(q);
        if (!matchName && !matchAdm && !matchForm && !matchAddress) return false;
      }
      return true;
    });
  }, [eligibleModalRecords, selectedChannel, reviewFilter, reviewSearch]);
  const selectedResendCount = useMemo(() => (
    eligibleModalRecords.filter((record) => selectedStudentIds.has(record.student_id) && record.sms_sent).length
  ), [eligibleModalRecords, selectedStudentIds]);
  const selectedFirstSendCount = selectedStudentIds.size - selectedResendCount;

  // Submission metrics for Headmaster Monitor
  const submittedClassesCount = registerStatus.submitted?.length || 0;
  const pendingClassesCount = registerStatus.pending?.length || 0;
  const totalClassesCount = submittedClassesCount + pendingClassesCount;
  const submissionPercentage = totalClassesCount > 0 ? Math.round((submittedClassesCount / totalClassesCount) * 100) : 0;

  // Handle SMS or Email Dispatch from Step 2
  const executeDispatch = async () => {
    if (selectedStudentIds.size === 0) return;

    if (selectedResendCount > 0) {
      const resendDecision = await Swal.fire({
        icon: 'warning',
        title: 'Confirm resend',
        html: `You selected <b>${selectedResendCount}</b> parent${selectedResendCount === 1 ? '' : 's'} who already received an alert. This may create duplicate messages and additional SMS cost.`,
        showCancelButton: true,
        confirmButtonText: `Resend ${selectedResendCount} alert${selectedResendCount === 1 ? '' : 's'}`,
        cancelButtonText: 'Review selection',
        confirmButtonColor: '#0284c7',
        focusCancel: true,
      });
      if (!resendDecision.isConfirmed) return;
    }

    if (selectedChannel === 'SMS' && !isSmsSupported) {
      Swal.fire({
        icon: 'error',
        title: 'Subscription Required',
        text: 'Attendance SMS is not enabled in your school\'s current subscription plan.'
      });
      return;
    }

    if (selectedChannel === 'EMAIL' && !isEmailSupported) {
      Swal.fire({
        icon: 'error',
        title: 'Subscription Required',
        text: 'Attendance Email is not enabled in your school\'s current subscription plan.'
      });
      return;
    }

    setDispatching(true);
    let totalDispatched = 0;
    let totalSkipped = 0;
    let totalFailed = 0;

    Swal.fire({
      title: `Dispatching ${selectedChannel} Alerts...`,
      html: `Please wait. Sending to <b>${selectedStudentIds.size}</b> verified addresses.<br/><br/><small>Do not close this page.</small>`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    try {
      const payloadBase = {
        date: selectedDate,
        statuses: [...modalStatuses],
        channels: [selectedChannel],
        student_ids: [...selectedStudentIds],
        ...(selectedForm ? { form: selectedForm } : {}),
        resend: dispatchMode === 'INCLUDE_RESEND',
        limit: 50
      };

      let remaining = selectedStudentIds.size;
      while (remaining > 0) {
        const response = await dispatchAttendanceSMS(payloadBase);
        totalDispatched += (response.dispatched_count || 0);
        totalSkipped += (response.skipped_no_phone || response.skipped_no_email || 0);
        totalFailed += (response.failed_api || 0);
        remaining = response.remaining_count ?? 0;

        const swalHtml = Swal.getHtmlContainer();
        if (swalHtml) {
          swalHtml.innerHTML = `Please wait. Sent <b>${totalDispatched}</b> messages via ${selectedChannel}.<br/>${remaining > 0 ? `Remaining: ${remaining}` : 'Finalizing...'}<br/><br/><small>Do not close this page.</small>`;
        }

        if (remaining > 0 && (response.dispatched_count + (response.skipped_no_phone || 0) + (response.skipped_no_email || 0) + response.failed_api === 0)) {
          break;
        }
      }

      setNotifyModalOpen(false);
      let msg = `Successfully sent ${totalDispatched} attendance ${selectedChannel} alerts to parents.`;
      if (totalSkipped > 0 || totalFailed > 0) {
        msg += `<br/><br/><small style="color: #ef4444;">Note: ${totalSkipped} skipped (invalid/missing contact), ${totalFailed} failed API delivery.</small>`;
      }

      await Swal.fire({
        icon: 'success',
        title: 'Dispatch Completed',
        html: msg,
        confirmButtonColor: '#0284c7'
      });
      fetchRecords(selectedDate);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Dispatch Failed',
        text: err?.data?.detail || err?.message || 'An error occurred during notification dispatch.',
        confirmButtonColor: '#ef4444'
      });
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="admin-attendance-monitor">
      {/* Top Header */}
      <div className="monitor-header">
        <div className="header-left">
          <button className="back-btn" onClick={() => navigate(PATHS.ADMIN.DASHBOARD)}>
            <ArrowLeft size={18} />
            <span>Dashboard</span>
          </button>
          <div>
            <h1>Attendance Review &amp; Operations</h1>
            <p>School-wide attendance compliance, daily turnout analytics &amp; automated notification dispatch.</p>
          </div>
        </div>

        <div className="header-actions" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {metrics.smsSent > 0 && (
            <button
              type="button"
              onClick={() => handleOpenNotifyModal('INCLUDE_RESEND')}
              disabled={dispatching}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '9px 16px',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid var(--color-border, #334155)',
                color: 'var(--color-text-secondary, #cbd5e1)',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: dispatching ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Resend attendance notification options"
            >
              <RotateCcw size={14} />
              <span>Resend Options</span>
            </button>
          )}

          <button 
            type="button"
            className="neo-btn-notify"
            onClick={() => handleOpenNotifyModal('PENDING_ONLY')}
            disabled={dispatching || totalSchoolPending === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '10px 20px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              color: '#fff',
              border: 'none',
              fontWeight: 600,
              fontSize: '0.9rem',
              cursor: (dispatching || totalSchoolPending === 0) ? 'not-allowed' : 'pointer',
              boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)'
            }}
          >
            <Send size={16} />
            <span>{dispatching ? 'Dispatching...' : `Notify Parents (${totalSchoolPending} Pending)`}</span>
          </button>
        </div>
      </div>

      {/* Headmaster Attendance Health & Submission Monitor (First Thing Visible) */}
      <div className="headmaster-monitor-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#818cf8' }}>
              <Activity size={20} />
            </div>
            <div>
              <h2 className="headmaster-monitor-title">
                TODAY'S ATTENDANCE HEALTH &amp; SUBMISSION MONITOR
              </h2>
              <p className="headmaster-monitor-subtitle">
                Executive summary of school register compliance &amp; student attendance health for today.
              </p>
            </div>
          </div>
        </div>

        <div className="headmaster-monitor-grid">
          {/* Left Column: Recharts Attendance Health Pie Chart */}
          <div className="headmaster-health-box">
            <div style={{ width: '160px', height: '160px', position: 'relative', flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Present', value: metrics.present, color: '#10b981' },
                      { name: 'Late', value: metrics.late, color: '#f59e0b' },
                      { name: 'Absent', value: metrics.absent, color: '#f43f5e' },
                      { name: 'Excused', value: metrics.excused, color: '#6366f1' },
                      { name: 'Not Marked', value: metrics.unmarked, color: '#475569' }
                    ].filter(d => d.value > 0)}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={74}
                    paddingAngle={3}
                    stroke="none"
                    dataKey="value"
                  >
                    {[
                      { name: 'Present', value: metrics.present, color: '#10b981' },
                      { name: 'Late', value: metrics.late, color: '#f59e0b' },
                      { name: 'Absent', value: metrics.absent, color: '#f43f5e' },
                      { name: 'Excused', value: metrics.excused, color: '#6366f1' },
                      { name: 'Not Marked', value: metrics.unmarked, color: '#475569' }
                    ].filter(d => d.value > 0).map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      background: 'var(--color-surface, #0f172a)', 
                      border: '1px solid var(--color-border, #334155)', 
                      borderRadius: '8px', 
                      color: 'var(--color-text-primary, #fff)', 
                      fontSize: '0.8rem',
                      boxShadow: '0 8px 16px rgba(0,0,0,0.4)'
                    }} 
                  />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }}>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)', lineHeight: 1.1 }}>{metrics.rate}%</div>
                <div style={{ fontSize: '0.55rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '3px 0' }}>HEALTH SCORE</div>
                <span style={{ 
                  display: 'inline-block',
                  fontSize: '0.55rem', 
                  fontWeight: 800, 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.04em',
                  padding: '1px 6px',
                  borderRadius: '6px',
                  background: parseFloat(metrics.rate) >= 90 ? 'rgba(16, 185, 129, 0.2)' : parseFloat(metrics.rate) >= 80 ? 'rgba(99, 102, 241, 0.2)' : 'rgba(244, 63, 94, 0.2)',
                  color: parseFloat(metrics.rate) >= 90 ? '#34d399' : parseFloat(metrics.rate) >= 80 ? '#818cf8' : '#fb7185'
                }}>
                  {parseFloat(metrics.rate) >= 90 ? 'EXCELLENT' : parseFloat(metrics.rate) >= 80 ? 'GOOD' : 'WARNING'}
                </span>
              </div>
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '4px', letterSpacing: '0.01em' }}>Attendance Breakdown</div>
              
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px rgba(16,185,129,0.4)' }}></span> 
                  Present
                </span>
                <strong style={{ color: '#10b981', fontWeight: 700 }}>{metrics.present}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#f59e0b', boxShadow: '0 0 8px rgba(245,158,11,0.4)' }}></span> 
                  Late
                </span>
                <strong style={{ color: '#f59e0b', fontWeight: 700 }}>{metrics.late}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#f43f5e', boxShadow: '0 0 8px rgba(244,63,94,0.4)' }}></span> 
                  Absent
                </span>
                <strong style={{ color: '#f43f5e', fontWeight: 700 }}>{metrics.absent}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#6366f1', boxShadow: '0 0 8px rgba(99,102,241,0.4)' }}></span> 
                  Excused
                </span>
                <strong style={{ color: '#818cf8', fontWeight: 700 }}>{metrics.excused}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem', paddingTop: '4px', borderTop: '1px solid var(--color-border, rgba(51, 65, 85, 0.4))' }}>
                <span style={{ color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#475569' }}></span> 
                  Not Marked
                </span>
                <strong style={{ color: 'var(--color-text-muted)', fontWeight: 700 }}>{metrics.unmarked}</strong>
              </div>
            </div>
          </div>

          {/* Right Column: Class Register Submissions */}
          <div className="headmaster-submission-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                CLASS REGISTER SUBMISSIONS
              </div>
              <span style={{
                background: 'rgba(245, 158, 11, 0.18)',
                color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: 800
              }}>
                {submissionPercentage}%
              </span>
            </div>

            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              {submittedClassesCount} of {totalClassesCount} classes submitted
            </div>

            {/* Gradient Progress Bar */}
            <div className="submission-progress-track">
              <div className="submission-progress-fill" style={{ width: `${submissionPercentage}%` }}></div>
            </div>

            {/* Scrollable Class Submission List */}
            <div className="custom-class-scroll-list">
              {registerStatus.pending?.map(p => (
                <div key={p.form_id} className="headmaster-pending-class-item">
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>{p.form_name}</div>
                    <div style={{ fontSize: '0.75rem', color: p.has_tutor ? 'var(--color-text-muted)' : '#f59e0b', marginTop: '1px' }}>
                      {p.has_tutor ? `Form tutor: ${p.teacher_name}` : '⚠️ No form tutor assigned'}
                    </div>
                  </div>
                  {p.has_tutor ? (
                    <a
                      href={p.teacher_phone ? `https://wa.me/${p.teacher_phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${p.teacher_name}, please submit today's attendance register for ${p.form_name}.`)}` : '#'}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        background: 'rgba(255, 255, 255, 0.08)',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        color: 'var(--color-text-primary)',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        textDecoration: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <MessageSquare size={12} /> Nudge
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(`${PATHS.ADMIN.PEOPLE_BASE}?tab=staff`)}
                      style={{
                        background: 'rgba(2, 132, 199, 0.2)',
                        border: '1px solid rgba(2, 132, 199, 0.4)',
                        color: '#38bdf8',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Assign ➔
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Row — all KPIs respond to active filters */}
      <div className="monitor-metrics-row">
        <div className="metric-pill metric-total" onClick={() => setStatusFilter('')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><Users size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.expectedTotal}</span>
            <span className="pill-lbl">Expected Turnout</span>
          </div>
        </div>

        <div className="metric-pill metric-total" onClick={() => setStatusFilter('')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><Users size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.total}</span>
            <span className="pill-lbl">Students Marked</span>
          </div>
        </div>

        <div className="metric-pill metric-present" onClick={() => setStatusFilter('PRESENT')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><UserCheck size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.present}</span>
            <span className="pill-lbl">Present</span>
          </div>
        </div>

        <div className="metric-pill metric-absent" onClick={() => setStatusFilter('ABSENT')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><AlertCircle size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.absent}</span>
            <span className="pill-lbl">Marked Absent</span>
          </div>
        </div>

        <div className="metric-pill metric-late" onClick={() => setStatusFilter('LATE')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><Clock size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.late}</span>
            <span className="pill-lbl">Marked Late</span>
          </div>
        </div>

        <div className="metric-pill" onClick={() => setStatusFilter('')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon" style={{ background: 'rgba(71, 85, 105, 0.2)', color: '#94a3b8' }}><Clock size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.unmarked}</span>
            <span className="pill-lbl">Not Marked</span>
          </div>
        </div>

        <div className="metric-pill metric-pending" onClick={() => setSmsFilter('PENDING')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><Send size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.smsPending}</span>
            <span className="pill-lbl">SMS Pending</span>
          </div>
        </div>

        <div className="metric-pill metric-sent" onClick={() => setSmsFilter('SENT')} style={{ cursor: 'pointer' }}>
          <div className="pill-icon"><CheckCircle2 size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.smsSent}</span>
            <span className="pill-lbl">SMS Sent Today</span>
          </div>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="monitor-filters-card">
        {/* Mobile Quick Action Bar (Visible on mobile) */}
        <div className="mobile-filter-quick-bar">
          <div className="mobile-date-stepper">
            <button
              type="button"
              className="mobile-step-btn"
              onClick={() => handleDateStep(-1)}
              title="Previous Day"
            >
              <ChevronLeft size={15} />
            </button>
            <input 
              type="date" 
              value={selectedDate} 
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mobile-date-input"
            />
            <button
              type="button"
              className="mobile-step-btn"
              onClick={() => handleDateStep(1)}
              title="Next Day"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="mobile-quick-actions-right">
            <button
              type="button"
              className={`mobile-filter-toggle-pill ${activeFiltersCount > 0 ? 'has-active' : ''} ${mobileFiltersOpen ? 'is-open' : ''}`}
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            >
              <Filter size={13} />
              <span>Filters</span>
              {activeFiltersCount > 0 && (
                <span className="active-count-badge">{activeFiltersCount}</span>
              )}
            </button>

            <button 
              type="button"
              className="mobile-refresh-icon-btn"
              onClick={() => fetchRecords(selectedDate)}
              title="Refresh attendance records"
            >
              <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            </button>
          </div>
        </div>

        <div className={`filters-grid ${mobileFiltersOpen ? 'mobile-expanded' : ''}`}>
          <div className="filter-group date-picker-group desktop-date-group">
            <label><Calendar size={15} /> Date</label>
            <div className="date-stepper-wrapper">
              <button
                type="button"
                className="stepper-arrow-btn"
                onClick={() => handleDateStep(-1)}
                title="Previous Day"
              >
                <ChevronLeft size={15} />
              </button>
              <input 
                type="date" 
                value={selectedDate} 
                onChange={(e) => setSelectedDate(e.target.value)}
                className="monitor-input stepper-input"
              />
              <button
                type="button"
                className="stepper-arrow-btn"
                onClick={() => handleDateStep(1)}
                title="Next Day"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="filter-group">
            <label><Filter size={15} /> Class</label>
            <select 
              value={selectedForm} 
              onChange={(e) => setSelectedForm(e.target.value)}
              className="monitor-select"
            >
              <option value="">All Classes</option>
              {forms.map(f => (
                <option key={f.id} value={f.name}>{f.name}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label><AlertCircle size={15} /> Status</label>
            <select 
              value={statusFilter} 
              onChange={(e) => setStatusFilter(e.target.value)}
              className="monitor-select"
            >
              <option value="">All Statuses</option>
              <option value="PRESENT">Present Only</option>
              <option value="ABSENT">Absent Only</option>
              <option value="LATE">Late Only</option>
              <option value="EXCUSED">Excused Only</option>
            </select>
          </div>

          <div className="filter-group">
            <label><Send size={15} /> SMS Dispatch</label>
            <select 
              value={smsFilter} 
              onChange={(e) => setSmsFilter(e.target.value)}
              className="monitor-select"
            >
              <option value="">All (Sent &amp; Pending)</option>
              <option value="PENDING">Pending Notification</option>
              <option value="SENT">Notification Sent</option>
            </select>
          </div>

          <div className="filter-group search-group">
            <label><Search size={15} /> Search Student</label>
            <input 
              type="text" 
              placeholder="Search by name, ID..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="monitor-input"
            />
          </div>

          <div className="filter-group refresh-group">
            <label>&nbsp;</label>
            <button 
              type="button"
              className="refresh-btn"
              onClick={() => fetchRecords(selectedDate)}
              title="Refresh attendance records"
            >
              <RefreshCw size={16} className={loading ? 'spinning' : ''} />
            </button>
          </div>

          {/* Mobile Filter Drawer Actions (Reset & Close) */}
          <div className="mobile-filter-drawer-actions">
            {activeFiltersCount > 0 && (
              <button
                type="button"
                className="mobile-clear-filters-btn"
                onClick={() => {
                  setSelectedForm('');
                  setStatusFilter('');
                  setSmsFilter('');
                  setSearchQuery('');
                }}
              >
                <X size={13} /> Clear Filters
              </button>
            )}
            <button
              type="button"
              className="mobile-close-filters-btn"
              onClick={() => setMobileFiltersOpen(false)}
            >
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="monitor-table-card">
        {loading ? (
          <div className="monitor-loading">
            <RefreshCw size={32} className="spinning text-primary" />
            <p>Loading attendance registers for {selectedDate}...</p>
          </div>
        ) : error ? (
          <div className="monitor-empty error">
            <AlertCircle size={40} />
            <p>{error}</p>
            <button type="button" className="retry-btn" onClick={() => fetchRecords(selectedDate)}>Retry</button>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="monitor-empty">
            <ShieldCheck size={48} className="empty-icon-good" />
            <h3>No Records Found</h3>
            <p>
              {records.length === 0 
                ? `No attendance records found for ${selectedDate}. Either attendance has not been taken yet or there are no active sessions.`
                : 'No records match your active search filters.'}
            </p>
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE VIEW (Screens >= 769px) */}
            <div className="table-responsive desktop-table-view">
            <table className="monitor-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student Name</th>
                  <th>Admission No.</th>
                  <th>Class / Form</th>
                  <th>Status</th>
                  <th>Guardian Contact</th>
                  <th>SMS Status</th>
                  <th style={{ textAlign: 'center' }}>Quick Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec, index) => {
                  const whatsappUrl = getWhatsAppUrl(rec.guardian_phone, rec.student_name, rec.status);
                  const cleanPhone = getCleanPhone(rec.guardian_phone);

                  return (
                    <tr key={rec.id || index}>
                      <td className="row-num">{index + 1}</td>
                      <td className="student-name">
                        <strong>{rec.student_name}</strong>
                      </td>
                      <td className="adm-no">{rec.admission_number || '—'}</td>
                      <td><span className="form-badge">{rec.form_name}</span></td>
                      <td>
                        <span className={`status-pill ${rec?.status ? rec.status.toLowerCase() : 'unknown'}`}>
                          {rec?.status === 'ABSENT' ? 'Absent' : rec?.status === 'LATE' ? 'Late' : rec?.status === 'PRESENT' ? 'Present' : rec?.status === 'EXCUSED' ? 'Excused' : 'Unknown'}
                        </span>
                      </td>
                      <td>
                        <div className="phone-wrapper">
                          <Phone size={14} className="phone-icon" />
                          <span>{rec.guardian_phone || 'No phone recorded'}</span>
                        </div>
                      </td>
                      <td>
                        {rec.sms_sent ? (
                          <span className="sms-badge sent">
                            <CheckCircle2 size={13} /> Sent
                          </span>
                        ) : (
                          <span className="sms-badge pending">
                            <Clock size={13} /> Pending
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="table-quick-actions-row">
                          {/* WhatsApp Chat */}
                          <a
                            href={whatsappUrl || '#'}
                            target={whatsappUrl ? "_blank" : undefined}
                            rel="noopener noreferrer"
                            className={`row-action-btn wa-btn ${!whatsappUrl ? 'disabled' : ''}`}
                            onClick={(e) => {
                              if (!whatsappUrl) {
                                e.preventDefault();
                                Swal.fire({
                                  icon: 'info',
                                  title: 'No Phone Number',
                                  text: `No phone number is recorded for ${rec.student_name}'s guardian.`,
                                  confirmButtonColor: '#0284c7'
                                });
                              }
                            }}
                            title={whatsappUrl ? `Chat with guardian on WhatsApp (${rec.guardian_phone})` : 'No phone recorded'}
                          >
                            <MessageCircle size={15} />
                          </a>

                          {/* Phone Call */}
                          <a
                            href={cleanPhone ? `tel:${cleanPhone}` : '#'}
                            className={`row-action-btn call-btn ${!cleanPhone ? 'disabled' : ''}`}
                            onClick={(e) => {
                              if (!cleanPhone) {
                                e.preventDefault();
                                Swal.fire({
                                  icon: 'info',
                                  title: 'No Phone Number',
                                  text: `No phone number is recorded for ${rec.student_name}'s guardian.`,
                                  confirmButtonColor: '#0284c7'
                                });
                              }
                            }}
                            title={cleanPhone ? `Call Guardian (${rec.guardian_phone})` : 'No phone recorded'}
                          >
                            <PhoneCall size={15} />
                          </a>

                          {/* Direct Send or Resend Notification */}
                          <button
                            type="button"
                            className={`row-action-btn ${rec.sms_sent ? 'resend-btn' : 'send-btn'}`}
                            onClick={() => handleSingleStudentDispatch(rec)}
                            disabled={singleDispatchingId === rec.id}
                            title={rec.sms_sent ? 'Resend Attendance Notice to Guardian' : 'Send Attendance Notice to Guardian (Pending)'}
                          >
                            {singleDispatchingId === rec.id ? (
                              <RefreshCw size={13} className="spinning" />
                            ) : rec.sms_sent ? (
                              <RotateCcw size={13} />
                            ) : (
                              <Send size={13} />
                            )}
                          </button>

                          {/* Edit Attendance Status */}
                          <button
                            type="button"
                            className="row-action-btn edit-status-btn"
                            onClick={() => handleOpenOverrideModal(rec)}
                            title={`Edit Status (Currently: ${rec.status})`}
                          >
                            <Edit3 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE ATTENDANCE CARDS VIEW (Screens <= 768px) */}
          <div className="mobile-attendance-cards">
            {/* Mobile Cards Header Bar with Expand / Collapse All */}
            <div className="mobile-cards-header-bar">
              <span className="mobile-count-text">
                Showing <strong>{filteredRecords.length}</strong> student{filteredRecords.length !== 1 ? 's' : ''}
              </span>
              {filteredRecords.length > 0 && (
                <button
                  type="button"
                  className="mobile-expand-toggle-btn"
                  onClick={() => {
                    if (expandedCardIds.size === filteredRecords.length) {
                      collapseAllCards();
                    } else {
                      expandAllCards();
                    }
                  }}
                >
                  {expandedCardIds.size === filteredRecords.length ? 'Collapse All' : 'Expand All'}
                </button>
              )}
            </div>

            {filteredRecords.map((rec, index) => {
              const cardId = rec.id || `idx-${index}`;
              const isExpanded = expandedCardIds.has(cardId);
              const whatsappUrl = getWhatsAppUrl(rec.guardian_phone, rec.student_name, rec.status);
              const cleanPhone = getCleanPhone(rec.guardian_phone);

              return (
                <div key={cardId} className={`mobile-student-card ${isExpanded ? 'expanded' : 'collapsed'}`}>
                  {/* Collapsible Click Target Header */}
                  <div 
                    className="mob-card-header"
                    onClick={() => toggleCardCollapse(cardId)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="mob-card-title-group">
                      <span className="mob-card-num">#{index + 1}</span>
                      <strong className="mob-student-name">{rec.student_name}</strong>
                      <span className="form-badge">{rec.form_name}</span>
                    </div>

                    <div className="mob-card-header-right">
                      {/* Status indicator dot */}
                      <span 
                        className={`mob-sms-dot ${rec.sms_sent ? 'sent' : 'pending'}`}
                        title={rec.sms_sent ? 'Notice Sent' : 'Notice Pending'}
                      />
                      <span className={`status-pill ${rec?.status ? rec.status.toLowerCase() : 'unknown'}`}>
                        {rec?.status === 'ABSENT' ? 'Absent' : rec?.status === 'LATE' ? 'Late' : rec?.status === 'PRESENT' ? 'Present' : rec?.status === 'EXCUSED' ? 'Excused' : 'Unknown'}
                      </span>
                      <span className="mob-collapse-icon">
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </span>
                    </div>
                  </div>

                  {/* Body revealed when expanded */}
                  {isExpanded && (
                    <div className="mob-card-collapsible-body">
                      <div className="mob-card-details">
                        <div className="mob-detail-item">
                          <span className="mob-detail-label">Admission:</span>
                          <span className="mob-detail-value">{rec.admission_number || '—'}</span>
                        </div>
                        <div className="mob-detail-item">
                          <span className="mob-detail-label">Guardian:</span>
                          <span className="mob-detail-value">
                            {cleanPhone ? (
                              <a href={`tel:${cleanPhone}`} className="mob-phone-link">
                                <Phone size={12} /> {rec.guardian_phone}
                              </a>
                            ) : (
                              <span style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>No phone recorded</span>
                            )}
                          </span>
                        </div>
                        <div className="mob-detail-item">
                          <span className="mob-detail-label">Alert Status:</span>
                          <span className="mob-detail-value">
                            {rec.sms_sent ? (
                              <span className="sms-badge sent">
                                <CheckCircle2 size={12} /> Sent
                              </span>
                            ) : (
                              <span className="sms-badge pending">
                                <Clock size={12} /> Pending
                              </span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Touch Action Toolbar */}
                      <div className="mob-card-actions">
                        <a
                          href={whatsappUrl || '#'}
                          target={whatsappUrl ? "_blank" : undefined}
                          rel="noopener noreferrer"
                          className={`mob-action-btn wa-btn ${!whatsappUrl ? 'disabled' : ''}`}
                          onClick={(e) => {
                            if (!whatsappUrl) {
                              e.preventDefault();
                              Swal.fire({
                                icon: 'info',
                                title: 'No Phone Number',
                                text: `No phone recorded for ${rec.student_name}'s guardian.`,
                                confirmButtonColor: '#0284c7'
                              });
                            }
                          }}
                        >
                          <MessageCircle size={15} />
                          <span>WhatsApp</span>
                        </a>

                        <a
                          href={cleanPhone ? `tel:${cleanPhone}` : '#'}
                          className={`mob-action-btn call-btn ${!cleanPhone ? 'disabled' : ''}`}
                          onClick={(e) => {
                            if (!cleanPhone) {
                              e.preventDefault();
                              Swal.fire({
                                icon: 'info',
                                title: 'No Phone Number',
                                text: `No phone recorded for ${rec.student_name}'s guardian.`,
                                confirmButtonColor: '#0284c7'
                              });
                            }
                          }}
                        >
                          <PhoneCall size={15} />
                          <span>Call</span>
                        </a>

                        <button
                          type="button"
                          className={`mob-action-btn ${rec.sms_sent ? 'resend-btn' : 'send-btn'}`}
                          onClick={() => handleSingleStudentDispatch(rec)}
                          disabled={singleDispatchingId === rec.id}
                        >
                          {singleDispatchingId === rec.id ? (
                            <RefreshCw size={13} className="spinning" />
                          ) : rec.sms_sent ? (
                            <RotateCcw size={13} />
                          ) : (
                            <Send size={13} />
                          )}
                          <span>{rec.sms_sent ? 'Resend' : 'Send'}</span>
                        </button>

                        <button
                          type="button"
                          className="mob-action-btn edit-btn"
                          onClick={() => handleOpenOverrideModal(rec)}
                        >
                          <Edit3 size={15} />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      </div>

      {/* Interactive Staged Notify Parents Modal */}
      {notifyModalOpen && createPortal(
        <div className="neo-modal-overlay">
          <div className="neo-modal-content" style={{ maxWidth: modalStep === 2 ? '840px' : '580px', width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
            <button
              type="button"
              onClick={() => setNotifyModalOpen(false)}
              disabled={dispatching}
              style={{ position: 'absolute', top: '20px', right: '20px', background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
            >
              <X size={22} />
            </button>

            {/* Header & Step Stepper */}
            <div>
              <div className="modal-stepper">
                <span className={`modal-step-badge ${modalStep === 1 ? 'active' : 'inactive'}`}>
                  <span>1</span> Channel &amp; Criteria
                </span>
                <ChevronRight size={14} style={{ color: 'var(--color-text-muted)' }} />
                <span className={`modal-step-badge ${modalStep === 2 ? 'active' : 'inactive'}`}>
                  <span>2</span> Address Review &amp; Dispatch
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '10px', marginBottom: '4px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(2, 132, 199, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
                  {selectedChannel === 'SMS' ? <Phone size={20} /> : <Mail size={20} />}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>
                    {modalStep === 1 ? 'Configure Parent Notifications' : `Review Recipient ${selectedChannel === 'SMS' ? 'Phone Numbers' : 'Email Addresses'}`}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                    {selectedForm ? `Scoped to class: ${selectedForm}` : 'School-Wide Attendance Dispatch'}
                  </span>
                </div>
              </div>
            </div>

            {/* STEP 1: CHOOSE CHANNEL & STATUSES */}
            {modalStep === 1 && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    1. Choose Notification Channel
                  </label>
                  <div className="channel-selector-grid">
                    <div 
                      className={`channel-card ${selectedChannel === 'SMS' ? 'active' : ''}`}
                      onClick={() => {
                        if (!isSmsSupported) {
                          Swal.fire({
                            icon: 'info',
                            title: 'SMS Package Required',
                            html: 'Automated SMS attendance alerts are not enabled on your current subscription plan.<br/><br/>Please upgrade your plan to unlock SMS notifications.',
                            confirmButtonText: 'View Billing Plans',
                            confirmButtonColor: '#0284c7',
                            showCancelButton: true
                          }).then(r => {
                            if (r.isConfirmed) navigate(PATHS.ADMIN.BILLING);
                          });
                          return;
                        }
                        setSelectedChannel('SMS');
                      }}
                      style={!isSmsSupported ? { opacity: 0.55, cursor: 'not-allowed', filter: 'grayscale(0.6)' } : {}}
                    >
                      <div className="channel-card-icon">
                        <Phone size={20} />
                      </div>
                      <div className="channel-card-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="channel-card-title">SMS Gateway</span>
                          {!isSmsSupported && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontWeight: 700 }}>
                              <Lock size={10} /> Package Required
                            </span>
                          )}
                        </div>
                        <span className="channel-card-desc">Direct text message sent to parent mobile phone numbers</span>
                      </div>
                      <div className="channel-card-radio">
                        {selectedChannel === 'SMS' && <div className="channel-card-radio-inner" />}
                      </div>
                    </div>

                    <div 
                      className={`channel-card ${selectedChannel === 'EMAIL' ? 'active' : ''}`}
                      onClick={() => {
                        if (!isEmailSupported) {
                          Swal.fire({
                            icon: 'info',
                            title: 'Email Package Required',
                            html: 'Automated Email attendance alerts are not enabled on your current subscription plan.<br/><br/>Please upgrade your plan to unlock Email notifications.',
                            confirmButtonText: 'View Billing Plans',
                            confirmButtonColor: '#0284c7',
                            showCancelButton: true
                          }).then(r => {
                            if (r.isConfirmed) navigate(PATHS.ADMIN.BILLING);
                          });
                          return;
                        }
                        setSelectedChannel('EMAIL');
                      }}
                      style={!isEmailSupported ? { opacity: 0.55, cursor: 'not-allowed', filter: 'grayscale(0.6)' } : {}}
                    >
                      <div className="channel-card-icon">
                        <Mail size={20} />
                      </div>
                      <div className="channel-card-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="channel-card-title">Email Notification</span>
                          {!isEmailSupported && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontWeight: 700 }}>
                              <Lock size={10} /> Package Required
                            </span>
                          )}
                        </div>
                        <span className="channel-card-desc">Formal email sent to verified parent/guardian inboxes</span>
                      </div>
                      <div className="channel-card-radio">
                        {selectedChannel === 'EMAIL' && <div className="channel-card-radio-inner" />}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dispatch Scope: Pending Only vs Include Resends */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    2. Dispatch Scope
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setDispatchMode('PENDING_ONLY')}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: `1.5px solid ${dispatchMode === 'PENDING_ONLY' ? '#0284c7' : 'var(--color-border, #334155)'}`,
                        background: dispatchMode === 'PENDING_ONLY' ? 'rgba(2, 132, 199, 0.15)' : 'var(--color-surface, #1e293b)',
                        color: dispatchMode === 'PENDING_ONLY' ? '#38bdf8' : 'var(--color-text-muted, #94a3b8)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Pending Only</div>
                      <div style={{ fontSize: '0.74rem', opacity: 0.8, marginTop: '2px' }}>
                        Only unnotified parents ({records.filter(r => !r.sms_sent).length})
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDispatchMode('INCLUDE_RESEND')}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: `1.5px solid ${dispatchMode === 'INCLUDE_RESEND' ? '#a855f7' : 'var(--color-border, #334155)'}`,
                        background: dispatchMode === 'INCLUDE_RESEND' ? 'rgba(168, 85, 247, 0.15)' : 'var(--color-surface, #1e293b)',
                        color: dispatchMode === 'INCLUDE_RESEND' ? '#c084fc' : 'var(--color-text-muted, #94a3b8)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <RotateCcw size={12} />
                        <span>Include Resends</span>
                      </div>
                      <div style={{ fontSize: '0.74rem', opacity: 0.8, marginTop: '2px' }}>
                        All marked parents ({records.length})
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    3. Select Attendance Statuses to Notify
                  </label>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {[
                      { status: 'ABSENT', label: 'Absent', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.1)', border: 'rgba(244, 63, 94, 0.3)' },
                      { status: 'LATE', label: 'Late', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)', border: 'rgba(245, 158, 11, 0.3)' },
                      { status: 'PRESENT', label: 'Present', color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)', border: 'rgba(16, 185, 129, 0.3)' },
                      { status: 'EXCUSED', label: 'Excused', color: '#818cf8', bg: 'rgba(99, 102, 241, 0.1)', border: 'rgba(99, 102, 241, 0.3)' }
                    ].map(({ status, label, color, bg, border }) => {
                      const pendingCount = records.filter(r => r.status === status && !r.sms_sent && (!selectedForm || r.form_name === selectedForm)).length;
                      const isChecked = modalStatuses.has(status);

                      return (
                        <label
                          key={status}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            background: isChecked ? bg : 'var(--color-surface-soft, #f1f5f9)',
                            border: `1px solid ${isChecked ? border : 'var(--color-border, #334155)'}`,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleModalStatus(status)}
                              disabled={dispatching}
                              style={{ width: '17px', height: '17px', accentColor: '#6366f1', cursor: 'pointer' }}
                            />
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600, color: isChecked ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} />
                              {label}
                            </span>
                          </div>
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '10px',
                            background: pendingCount > 0 ? (isChecked ? color : 'var(--color-surface-hover)') : 'var(--color-surface-soft)',
                            color: pendingCount > 0 ? '#fff' : 'var(--color-text-muted)'
                          }}>
                            {pendingCount} pending
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '8px', padding: '0 2px' }}>
                    <span>
                      Potential recipients: <strong style={{ color: '#0284c7', fontSize: '0.9rem' }}>{eligibleModalRecords.length}</strong> parent(s)
                    </span>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => setModalStatuses(new Set(ALL_STATUSES))}
                        disabled={dispatching}
                        style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalStatuses(new Set())}
                        disabled={dispatching}
                        style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                </div>

                {/* Step 1 Actions */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setNotifyModalOpen(false)}
                    disabled={dispatching}
                    style={{ padding: '8px 16px', background: 'var(--color-surface-soft)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', cursor: 'pointer', fontSize: '0.85rem' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleProceedToReview}
                    disabled={
                      eligibleModalRecords.length === 0 || 
                      modalStatuses.size === 0 ||
                      (selectedChannel === 'SMS' && !isSmsSupported) ||
                      (selectedChannel === 'EMAIL' && !isEmailSupported)
                    }
                    style={{
                      padding: '8px 20px',
                      background: (
                        eligibleModalRecords.length === 0 || 
                        modalStatuses.size === 0 ||
                        (selectedChannel === 'SMS' && !isSmsSupported) ||
                        (selectedChannel === 'EMAIL' && !isEmailSupported)
                      ) ? 'var(--color-surface-soft)' : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#fff',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: (
                        eligibleModalRecords.length === 0 || 
                        modalStatuses.size === 0 ||
                        (selectedChannel === 'SMS' && !isSmsSupported) ||
                        (selectedChannel === 'EMAIL' && !isEmailSupported)
                      ) ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      boxShadow: (
                        eligibleModalRecords.length === 0 || 
                        modalStatuses.size === 0 ||
                        (selectedChannel === 'SMS' && !isSmsSupported) ||
                        (selectedChannel === 'EMAIL' && !isEmailSupported)
                      ) ? 'none' : '0 4px 12px rgba(2, 132, 199, 0.4)'
                    }}
                  >
                    <span>
                      {(selectedChannel === 'SMS' && !isSmsSupported) || (selectedChannel === 'EMAIL' && !isEmailSupported)
                        ? 'Package Upgrade Required'
                        : `Next: Review Addresses (${eligibleModalRecords.length})`}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </>
            )}

            {/* STEP 2: REVIEW RECIPIENT ADDRESSES BEFORE PROCEEDING */}
            {modalStep === 2 && (
              <>
                {/* Search & Filter Bar */}
                <div className="review-toolbar">
                  <div className="review-search-box">
                    <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                    <input
                      type="text"
                      placeholder={`Search student, class, or ${selectedChannel === 'SMS' ? 'phone...' : 'email...'}`}
                      value={reviewSearch}
                      onChange={(e) => setReviewSearch(e.target.value)}
                      className="monitor-input"
                      style={{ paddingLeft: '36px', height: '38px', fontSize: '0.84rem' }}
                    />
                  </div>

                  <div className="review-filter-pills">
                    <button
                      type="button"
                      onClick={() => setReviewFilter('ALL')}
                      className="filter-tab-pill"
                      style={{
                        background: reviewFilter === 'ALL' ? '#0284c7' : 'rgba(148, 163, 184, 0.12)',
                        color: reviewFilter === 'ALL' ? '#fff' : 'var(--color-text-muted)',
                        borderColor: reviewFilter === 'ALL' ? '#0284c7' : 'transparent'
                      }}
                    >
                      All ({eligibleModalRecords.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewFilter('PENDING')}
                      className="filter-tab-pill"
                      style={{
                        background: reviewFilter === 'PENDING' ? '#0284c7' : 'rgba(2, 132, 199, 0.12)',
                        color: reviewFilter === 'PENDING' ? '#fff' : '#38bdf8',
                        borderColor: reviewFilter === 'PENDING' ? '#0284c7' : 'rgba(2, 132, 199, 0.25)'
                      }}
                    >
                      Pending Only ({eligibleModalRecords.filter(r => !r.sms_sent).length})
                    </button>
                    {dispatchMode === 'INCLUDE_RESEND' && (
                      <button
                        type="button"
                        onClick={() => setReviewFilter('SENT')}
                        className="filter-tab-pill"
                        style={{
                          background: reviewFilter === 'SENT' ? '#a855f7' : 'rgba(168, 85, 247, 0.12)',
                          color: reviewFilter === 'SENT' ? '#fff' : '#c084fc',
                          borderColor: reviewFilter === 'SENT' ? '#a855f7' : 'rgba(168, 85, 247, 0.25)'
                        }}
                      >
                        <RotateCcw size={12} />
                        Already Sent ({eligibleModalRecords.filter(r => r.sms_sent).length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReviewFilter('VALID')}
                      className="filter-tab-pill"
                      style={{
                        background: reviewFilter === 'VALID' ? '#10b981' : 'rgba(16, 185, 129, 0.12)',
                        color: reviewFilter === 'VALID' ? '#fff' : '#10b981',
                        borderColor: reviewFilter === 'VALID' ? '#10b981' : 'rgba(16, 185, 129, 0.25)'
                      }}
                    >
                      <ShieldCheck size={13} />
                      {selectedChannel === 'EMAIL' ? 'Verified' : 'Valid'} ({
                        selectedChannel === 'EMAIL'
                          ? eligibleModalRecords.filter(r => Boolean(r.guardian_email?.trim()) && r.is_guardian_email_verified).length
                          : eligibleModalRecords.filter(r => Boolean(r.guardian_phone?.trim())).length
                      })
                    </button>
                    {selectedChannel === 'EMAIL' && (
                      <button
                        type="button"
                        onClick={() => setReviewFilter('UNVERIFIED')}
                        className="filter-tab-pill"
                        style={{
                          background: reviewFilter === 'UNVERIFIED' ? '#f59e0b' : 'rgba(245, 158, 11, 0.12)',
                          color: reviewFilter === 'UNVERIFIED' ? '#fff' : '#f59e0b',
                          borderColor: reviewFilter === 'UNVERIFIED' ? '#f59e0b' : 'rgba(245, 158, 11, 0.25)'
                        }}
                      >
                        <AlertTriangle size={13} />
                        Unverified ({eligibleModalRecords.filter(r => Boolean(r.guardian_email?.trim()) && !r.is_guardian_email_verified).length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReviewFilter('MISSING')}
                      className="filter-tab-pill"
                      style={{
                        background: reviewFilter === 'MISSING' ? '#f43f5e' : 'rgba(244, 63, 94, 0.12)',
                        color: reviewFilter === 'MISSING' ? '#fff' : '#f43f5e',
                        borderColor: reviewFilter === 'MISSING' ? '#f43f5e' : 'rgba(244, 63, 94, 0.25)'
                      }}
                    >
                      Missing ({eligibleModalRecords.filter(r => !Boolean((selectedChannel === 'SMS' ? r.guardian_phone : r.guardian_email)?.trim())).length})
                    </button>
                  </div>
                </div>

                {/* Recipient Address List */}
                <div className="recipient-review-container">
                  {reviewFilteredRecords.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '36px 10px', color: 'var(--color-text-muted)', fontSize: '0.88rem' }}>
                      No recipients match your review filter.
                    </div>
                  ) : (
                    reviewFilteredRecords.map((r) => {
                      const address = selectedChannel === 'SMS' ? r.guardian_phone : r.guardian_email;
                      const hasAddress = Boolean(address && address.trim());
                      const isVerified = selectedChannel === 'EMAIL' ? Boolean(r.is_guardian_email_verified) : true;
                      const isEligible = hasAddress && isVerified;
                      const isSelected = selectedStudentIds.has(r.student_id);

                      return (
                        <div 
                          key={r.id || r.student_id} 
                          className={`recipient-review-item ${isSelected ? 'selected' : ''}`}
                          style={{ opacity: isEligible ? 1 : 0.6 }}
                        >
                          <div className="recipient-info-left">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!isEligible || dispatching}
                              onChange={() => toggleStudentSelection(r.student_id)}
                              title={!hasAddress ? 'Missing contact address' : !isVerified ? 'Parent must verify email on student portal before receiving alerts' : 'Include recipient in dispatch'}
                              style={{ width: '18px', height: '18px', accentColor: '#0284c7', cursor: isEligible ? 'pointer' : 'not-allowed', flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="recipient-meta-primary">
                                <span className="recipient-student-name">{r.student_name}</span>
                                <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', background: 'rgba(148, 163, 184, 0.15)', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                                  {r.form_name}
                                </span>
                                <span style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '5px',
                                  letterSpacing: '0.04em',
                                  background: r.status === 'ABSENT' ? 'rgba(244,63,94,0.18)' : r.status === 'LATE' ? 'rgba(245,158,11,0.18)' : 'rgba(16,185,129,0.18)',
                                  color: r.status === 'ABSENT' ? '#fb7185' : r.status === 'LATE' ? '#fbbf24' : '#34d399'
                                }}>
                                  {r.status}
                                </span>
                              </div>
                              <div className="recipient-adm-tag" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                                <span>Adm: {r.admission_number || '—'}</span>
                                {r.sms_sent ? (
                                  <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <RotateCcw size={9} /> Already Sent (Resend)
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: 'rgba(2, 132, 199, 0.15)', color: '#38bdf8' }}>
                                    ● Pending
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ flexShrink: 0 }}>
                            {hasAddress ? (
                              selectedChannel === 'EMAIL' ? (
                                isVerified ? (
                                  <span className="recipient-address-badge verified">
                                    <ShieldCheck size={14} />
                                    <span>{address}</span>
                                    <strong style={{ fontSize: '0.7rem', opacity: 0.9 }}>• Verified</strong>
                                  </span>
                                ) : (
                                  <span className="recipient-address-badge unverified" title="Parent must confirm on student portal">
                                    <AlertTriangle size={14} />
                                    <span>{address}</span>
                                    <strong style={{ fontSize: '0.7rem', opacity: 0.9 }}>• Unverified</strong>
                                  </span>
                                )
                              ) : (
                                <span className="recipient-address-badge verified">
                                  <Phone size={14} />
                                  <span>{address}</span>
                                </span>
                              )
                            ) : (
                              <span className="recipient-address-badge missing">
                                <AlertTriangle size={14} />
                                <span>{selectedChannel === 'SMS' ? 'No Phone Recorded' : 'No Email Recorded'}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Review Summary Helper */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--color-text-muted)', padding: '0 2px' }}>
                  <span>
                    Selected for {selectedChannel} dispatch: <strong style={{ color: '#0284c7', fontSize: '0.9rem' }}>{selectedStudentIds.size}</strong> parent(s)
                    {selectedResendCount > 0 && (
                      <strong style={{ display: 'block', color: '#f59e0b', marginTop: '4px' }}>
                        {selectedFirstSendCount} first-time · {selectedResendCount} resend{selectedResendCount === 1 ? '' : 's'}
                      </strong>
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={selectOnlyPendingInReview}
                      disabled={dispatching}
                      style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', padding: 0, textDecoration: 'underline', fontWeight: 600 }}
                    >
                      Select Pending Valid
                    </button>
                    <button
                      type="button"
                      onClick={selectAllValidInReview}
                      disabled={dispatching}
                      style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer', padding: 0, textDecoration: 'underline', fontWeight: 600 }}
                    >
                      Select All Pending Valid
                    </button>
                    <button
                      type="button"
                      onClick={deselectAllInReview}
                      disabled={dispatching}
                      style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Step 2 Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setModalStep(1)}
                    disabled={dispatching}
                    style={{ padding: '8px 16px', background: 'var(--color-surface-soft)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', cursor: 'pointer', fontSize: '0.85rem' }}
                  >
                    ⬅ Back to Channel &amp; Status
                  </button>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setNotifyModalOpen(false)}
                      disabled={dispatching}
                      style={{ padding: '8px 16px', background: 'var(--color-surface-soft)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', cursor: 'pointer', fontSize: '0.85rem' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={executeDispatch}
                      disabled={dispatching || selectedStudentIds.size === 0}
                      style={{
                        padding: '8px 20px',
                        background: (dispatching || selectedStudentIds.size === 0) ? 'var(--color-surface-soft)' : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        cursor: (dispatching || selectedStudentIds.size === 0) ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: (dispatching || selectedStudentIds.size === 0) ? 'none' : '0 4px 12px rgba(2, 132, 199, 0.4)'
                      }}
                    >
                      <Send size={15} />
                      <span>{dispatching ? 'Dispatching...' : `Send ${selectedStudentIds.size} ${selectedChannel === 'EMAIL' ? 'Verified Email' : 'SMS'} Alert${selectedStudentIds.size === 1 ? '' : 's'}`}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Edit Attendance Status Modal */}
      {overrideModalOpen && targetRecord && createPortal(
        <div className="neo-modal-overlay" style={{ zIndex: 9999 }}>
          <div className="neo-modal-content" style={{ maxWidth: '440px', width: '100%' }}>
            <button
              type="button"
              onClick={() => setOverrideModalOpen(false)}
              disabled={overrideSubmitting}
              style={{ position: 'absolute', top: '18px', right: '18px', background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>

            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>
                Edit Attendance Status
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                {targetRecord.student_name} &bull; {targetRecord.form_name} &bull; {targetRecord.admission_number || 'No ID'}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                  Select Status:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {[
                    { status: 'PRESENT', label: 'Present', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.4)' },
                    { status: 'ABSENT', label: 'Absent', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.12)', border: 'rgba(244, 63, 94, 0.4)' },
                    { status: 'LATE', label: 'Late', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.4)' },
                    { status: 'EXCUSED', label: 'Excused', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.12)', border: 'rgba(129, 140, 248, 0.4)' }
                  ].map(opt => (
                    <button
                      key={opt.status}
                      type="button"
                      onClick={() => setOverrideStatus(opt.status)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: `1.5px solid ${overrideStatus === opt.status ? opt.border : 'var(--color-border, #334155)'}`,
                        background: overrideStatus === opt.status ? opt.bg : 'var(--color-surface, #1e293b)',
                        color: overrideStatus === opt.status ? opt.color : 'var(--color-text-muted, #94a3b8)',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: opt.color }} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                  Reason / Remark (Optional):
                </label>
                <textarea
                  value={overrideRemark}
                  onChange={(e) => setOverrideRemark(e.target.value)}
                  placeholder="e.g. Doctor's note submitted, guardian called school office..."
                  style={{
                    width: '100%',
                    minHeight: '70px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border, #334155)',
                    background: 'var(--color-surface-soft, #0f172a)',
                    color: 'var(--color-text-primary, #f8fafc)',
                    padding: '10px 12px',
                    fontSize: '0.84rem',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setOverrideModalOpen(false)}
                  disabled={overrideSubmitting}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border, #334155)',
                    background: 'transparent',
                    color: 'var(--color-text-primary, #f8fafc)',
                    fontSize: '0.85rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveOverride}
                  disabled={overrideSubmitting}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: overrideSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {overrideSubmitting ? 'Saving...' : 'Save Override'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
