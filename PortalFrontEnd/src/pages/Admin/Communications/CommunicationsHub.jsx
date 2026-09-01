import React, { useState, useEffect, useCallback } from 'react';
import {
  Megaphone, Mail, MessageSquare, Globe, Loader2, CheckCircle2, AlertTriangle,
  X, RefreshCw, Send, Eye, RotateCcw, GraduationCap, Building2, Wallet, Users,
  Search, UserCheck,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { API_BASE_URL } from '../../../api/config';
import { useTitle } from '../../../hooks/useTitle';
import './CommunicationsHub.css';

const STATUS_META = {
  DRAFT:      { label: 'Draft',      tone: 'neutral' },
  SENDING:    { label: 'Sending…',   tone: 'info' },
  SENT:       { label: 'Sent',       tone: 'success' },
  PARTIALLY_SENT: { label: 'Partial', tone: 'warn' },
  FAILED:     { label: 'Failed',     tone: 'danger' },
};

export default function CommunicationsHub() {
  useTitle('Communications Center');
  const { accessToken } = useAuthStore();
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

  // ---- Composer -------------------------------------------------------
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [channels, setChannels] = useState({ EMAIL: true, SMS: true });
  const [audienceType, setAudienceType] = useState('ALL_PARENTS');
  const [formsSel, setFormsSel] = useState([]);
  const [deptsSel, setDeptsSel] = useState([]);
  const [studentsSel, setStudentsSel] = useState([]);   // {id, name, admission_number, form, guardian_name, guardian_phone}
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState([]);
  const [studentSearching, setStudentSearching] = useState(false);
  const [studentMsg, setStudentMsg] = useState(null);
  const [composeDraftId, setComposeDraftId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [composeBusy, setComposeBusy] = useState(false);
  const [composeMsg, setComposeMsg] = useState(null); // {tone, text}

  // ---- Announcements ---------------------------------------------------
  const [announcements, setAnnouncements] = useState([]);
  const [annLoading, setAnnLoading] = useState(true);
  const [annActionId, setAnnActionId] = useState(null);

  // ---- Modals -----------------------------------------------------------
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('50');
  const [topupData, setTopupData] = useState(null);   // {authorization_url, reference}
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMsg, setTopupMsg] = useState(null);

  const [deliverOpen, setDeliverOpen] = useState(null);  // announcement
  const [dispatches, setDispatches] = useState([]);

  const [retryOpen, setRetryOpen] = useState(null);      // announcement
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

  useEffect(() => {
    loadCredit();
    loadAnnouncements();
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

  // ---- Composer helpers --------------------------------------------------

  const basePayload = () => ({
    title,
    body,
    channels: Object.entries(channels).filter(([, v]) => v).map(([k]) => k),
    audience_type: audienceType,
    audience_forms: audienceType === 'BY_FORM' ? formsSel : [],
    audience_departments: audienceType === 'BY_DEPARTMENT' ? deptsSel : [],
    audience_students: audienceType === 'BY_STUDENTS' ? studentsSel.map(s => s.id) : [],
  });

  const saveDraft = async () => {
    if (!title.trim() || !body.trim()) {
      setComposeMsg({ tone: 'danger', text: 'Title and message are required.' });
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
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not save draft.');
      const saved = await res.json();
      if (!id) {
        setComposeDraftId(saved.id);
        setAnnouncements(prev => [saved, ...prev]);
      } else {
        setAnnouncements(prev => prev.map(a => a.id === saved.id ? saved : a));
      }
      setComposeMsg({ tone: 'success', text: `Draft saved${!id ? ' — you can now preview the audience.' : '.'}` });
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
      if (!res.ok) throw new Error('Could not preview audience.');
      setPreview(await res.json());
    } catch (e) {
      setComposeMsg({ tone: 'danger', text: e.message });
    } finally { setComposeBusy(false); }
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
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Batch processing failed.');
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
          setComposeDraftId(null);
          setTitle(''); setBody(''); setChannels({ EMAIL: true, SMS: true });
          setAudienceType('ALL_PARENTS'); setFormsSel([]); setDeptsSel([]); setStudentsSel([]); setStudentResults([]); setStudentQuery(''); setPreview(null);
       }
    }
  };

  const sendNow = async () => {
    const id = composeDraftId || await saveDraft();
    if (!id) return;
    setComposeBusy(true);
    setComposeMsg({ tone: 'info', text: 'Preparing announcement...' });
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${id}/send/`, {
        method: 'POST', headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send.');
      
      if (data.announcement) {
        setAnnouncements(prev => prev.map(a => a.id === data.announcement.id ? data.announcement : a));
      }
      
      await processBatches(id, true);
    } catch (e) {
      setComposeMsg({ tone: 'danger', text: e.message });
    } finally { setComposeBusy(false); }
  };

  // ---- List item actions ---------------------------------------------------

  const sendExisting = async (ann) => {
    setAnnActionId(ann.id);
    try {
      if (ann.status !== 'SENDING') {
        const res = await fetch(`${API_BASE_URL}/communications/announcements/${ann.id}/send/`, {
          method: 'POST', headers: authHeaders(),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not prepare dispatch.');
        setAnnouncements(prev => prev.map(a => a.id === ann.id ? (data.announcement || { ...a, status: 'SENDING' }) : a));
      }
      
      await processBatches(ann.id, false);
    } catch (e) {
      alert(e.message);
    } finally { setAnnActionId(null); }
  };

  const openDelivery = async (ann) => {
    setDeliverOpen(ann);
    setDispatches([]);
    try {
      const res = await fetch(`${API_BASE_URL}/communications/announcements/${ann.id}/dispatches/?limit=500`, { headers: authHeaders() });
      if (res.ok) setDispatches(await res.json());
    } catch { /* ignore */ }
  };

  const openRetry = (ann) => {
    setRetryOpen(ann);
    const fixes = {};
    (ann.total_failed ? ann.dispatches_failed || [] : []).forEach(() => {});
    setRetryFixes({});
    setRetryMsg(null);
    // load failed dispatch list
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retry failed.');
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not initialise top-up.');
      
      if (data.inline) {
        if (!window.PaystackPop) {
          throw new Error("Payment gateway is still loading. Please try again in a moment.");
        }
        setTopupData(data); // So we can fall back to manual verification if needed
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

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  const balance = parseFloat(credit.balance || '0');
  const costPerSms = parseFloat(credit.cost_per_sms || '0.05');
  const segCount = Math.max(1, Math.ceil((body || '').length / 160));

  return (
    <div className="comm-hub">
      {/* Header */}
      <div className="comm-header">
        <div className="comm-header-left">
          <div className="comm-header-icon"><Megaphone size={22} /></div>
          <div>
            <h1>Communications Center</h1>
            <p>Compose announcements and broadcast to guardians by email or SMS.</p>
          </div>
        </div>
        <button className="comm-credit-btn" onClick={() => setTopupOpen(true)}>
          <Wallet size={16} />
          <span>SMS Credit: GH₵ {balance.toFixed(2)}</span>
        </button>
      </div>

      {/* Composer */}
      <div className="comm-composer">
        <div className="comm-card-title">
          <div>
            <h2>New Announcement</h2>
            <p>Write once — deliver through both channels to every guardian in the audience.</p>
          </div>
        </div>

        <div className="comm-grid">
          <div className="comm-left">
            <label className="comm-label">Message title</label>
            <input
              className="comm-input"
              placeholder="e.g. Term 2 Examination Fees Due"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />

            <label className="comm-label">Message body</label>
            <textarea
              className="comm-textarea"
              rows={5}
              placeholder={'Dear Parent,\n\nThis is a reminder that Term 2 examination fees are due by Friday.\nThank you.\n- School Administration'}
              value={body}
              onChange={e => setBody(e.target.value)}
            />
            <div className="comm-char-count">{body.length} chars · SMS segments: {segCount}</div>
          </div>

          <div className="comm-right">
            <div className="comm-channels">
              <span className="comm-label-inline">Deliver via:</span>
              <button
                type="button"
                className={`comm-chip ${channels.EMAIL ? 'on' : ''}`}
                onClick={() => setChannels(c => ({ ...c, EMAIL: !c.EMAIL }))}
              >
                <Mail size={14} /> Email
              </button>
              <button
                type="button"
                className={`comm-chip ${channels.SMS ? 'on' : ''}`}
                onClick={() => setChannels(c => ({ ...c, SMS: !c.SMS }))}
              >
                <MessageSquare size={14} /> SMS
                <span className="comm-chip-cost">GH₵ {(segCount * costPerSms).toFixed(2)}/msg</span>
              </button>
            </div>

            <label className="comm-label">Audience</label>
            <div className="comm-audience-opts">
              {[
                ['ALL_PARENTS', Users, 'Whole School — all parents/guardians'],
                ['BY_FORM', GraduationCap, 'Specific Class(es)'],
                ['BY_DEPARTMENT', Building2, 'Specific Department'],
                ['BY_STUDENTS', UserCheck, 'Specific Students'],
              ].map(([key, Icon, lbl]) => (
                <button
                  key={key}
                  type="button"
                  className={`comm-aud-opt ${audienceType === key ? 'on' : ''}`}
                  onClick={() => setAudienceType(key)}
                >
                  <Icon size={15} /> {lbl}
                </button>
              ))}
            </div>

            {audienceType === 'BY_FORM' && (
              <select
                className="comm-input comm-multi"
                multiple
                value={formsSel}
                onChange={e => setFormsSel(Array.from(e.target.selectedOptions, o => Number(o.value)))}
              >
                {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            )}
            {audienceType === 'BY_DEPARTMENT' && (
              <select
                className="comm-input comm-multi"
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
                    placeholder="Search by name or admission number…"
                    value={studentQuery}
                    onChange={e => setStudentQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); searchStudents(); } }}
                  />
                  <button type="button" className="comm-btn ghost comm-search-btn" onClick={searchStudents} disabled={studentSearching}>
                    {studentSearching ? <Loader2 size={15} className="spin" /> : <Search size={15} />} Find
                  </button>
                </div>
                {studentMsg && (
                  <div className={`comm-msg ${studentMsg.tone}`}>
                    {studentMsg.tone === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                    {studentMsg.text}
                  </div>
                )}
                {studentResults.length > 0 && (
                  <div className="comm-student-results">
                    {studentResults.map(s => {
                      const on = studentsSel.some(x => x.id === s.id);
                      return (
                        <button key={s.id} type="button" className={`comm-student-row ${on ? 'on' : ''}`} onClick={() => toggleStudent(s)}>
                          <span className="comm-student-name">{s.name}</span>
                          <span className="comm-student-meta">{s.admission_number || '—'} · {s.form || 'Unassigned'}</span>
                          <span className="comm-student-guardian">{s.guardian_name || 'Guardian'} · {s.guardian_phone || 'No phone'}</span>
                          <CheckCircle2 size={15} className="comm-student-check" />
                        </button>
                      );
                    })}
                  </div>
                )}
                {studentsSel.length > 0 && (
                  <div className="comm-student-count">
                    {studentsSel.length} student{studentsSel.length === 1 ? '' : 's'} selected
                  </div>
                )}
                {studentsSel.length > 0 && (
                  <div className="comm-student-chips">
                    {studentsSel.map(s => (
                      <span key={s.id} className="comm-student-chip">
                        {s.name}
                        <button type="button" className="comm-student-x" onClick={() => toggleStudent(s)}><X size={13} /></button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {preview && (
              <div className="comm-preview">
                <CheckCircle2 size={15} />
                <span>
                  <strong>{preview.total}</strong> guardians ({preview.emails} with email · {preview.sms} with phone)
                </span>
                {channels.SMS && (
                  <span className="comm-preview-cost">
                    Est. SMS cost: <strong>GH₵ {(parseFloat(preview.sms_cost_estimated || 0)).toFixed(2)}</strong>
                  </span>
                )}
              </div>
            )}

            {composeMsg && (
              <div className={`comm-msg ${composeMsg.tone}`}>
                {composeMsg.tone === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                {composeMsg.text}
              </div>
            )}

            <div className="comm-actions">
              <button className="comm-btn ghost" onClick={runPreview} disabled={composeBusy}>
                {composeBusy ? <Loader2 size={15} className="spin" /> : <Globe size={15} />} Preview
              </button>
              <button className="comm-btn primary" onClick={sendNow} disabled={composeBusy}>
                {composeBusy ? <Loader2 size={15} className="spin" /> : <Send size={15} />} Send Now
              </button>
            </div>
            <p className="comm-hint">Sending requires sufficient SMS credit when SMS is selected.</p>
          </div>
        </div>
      </div>

      {/* Announcements list */}
      <div className="comm-composer">
        <div className="comm-card-title">
          <div>
            <h2>Announcement History</h2>
            <p>Delivery status and per-recipient reporting for every broadcast.</p>
          </div>
          <button className="comm-btn ghost" onClick={loadAnnouncements} disabled={annLoading}>
            <RefreshCw size={15} className={annLoading ? 'spin' : ''} /> Refresh
          </button>
        </div>

        {annLoading && announcements.length === 0 ? (
          <div className="comm-empty"><Loader2 className="spin" size={22} /> Loading announcements…</div>
        ) : announcements.length === 0 ? (
          <div className="comm-empty"><Megaphone size={22} /> No announcements yet — compose your first one above.</div>
        ) : (
          <div className="comm-table-wrap">
            <table className="comm-table">
              <thead>
                <tr>
                  <th>Announcement</th>
                  <th>Audience</th>
                  <th>Channels</th>
                  <th>Delivered</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map(ann => {
                  const st = STATUS_META[ann.status] || STATUS_META.DRAFT;
                  return (
                    <tr key={ann.id}>
                      <td>
                        <div className="comm-ann-title">{ann.title}</div>
                        <div className="comm-ann-meta">
                          {new Date(ann.created_at).toLocaleDateString()} · {ann.created_by_name || 'Staff'}
                          {ann.sms_cost_estimated > 0 && (` · SMS est GH₵ ${parseFloat(ann.sms_cost_estimated).toFixed(2)}`)}
                        </div>
                      </td>
                      <td>
                        <span className="comm-aud-label">
                          {ann.audience_type === 'ALL_PARENTS' ? 'Whole School'
                            : ann.audience_type === 'BY_FORM'
                              ? (ann.audience_forms_detail || []).map(f => f.name).join(', ') || 'Classes'
                              : ann.audience_type === 'BY_DEPARTMENT'
                                ? (ann.audience_departments_detail || []).map(d => d.name).join(', ') || 'Dept'
                                : (ann.audience_students_detail || []).length
                                  ? `${(ann.audience_students_detail || []).length} student(s)`
                                  : 'Selected Students'}
                        </span>
                      </td>
                      <td className="comm-ch-list">
                        {(ann.channels || []).map(ch => (
                          <span key={ch} className={`comm-mini-badge ${ch === 'SMS' ? 'sms' : 'email'}`}>
                            {ch === 'SMS' ? <MessageSquare size={11} /> : <Mail size={11} />} {ch}
                          </span>
                        ))}
                      </td>
                      <td>
                        {ann.total_delivered}/{ann.total_dispatched || ann.total_recipients}
                        {ann.total_failed > 0 && <span className="comm-failed-count"> · {ann.total_failed} failed</span>}
                      </td>
                      <td><span className={`comm-status ${st.tone}`}>{st.label}</span></td>
                      <td>
                        <div className="comm-row-actions">
                          {ann.status === 'DRAFT' && (
                            <button className="comm-row-btn send" onClick={() => sendExisting(ann)} disabled={annActionId === ann.id}>
                              {annActionId === ann.id ? <Loader2 size={13} className="spin" /> : <Send size={13} />} Send
                            </button>
                          )}
                          {ann.status === 'SENDING' && (
                            <button className="comm-row-btn send" onClick={() => sendExisting(ann)} disabled={annActionId === ann.id}>
                              {annActionId === ann.id ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Resume
                            </button>
                          )}
                          <button className="comm-row-btn" onClick={() => openDelivery(ann)}>
                            <Eye size={13} /> Report
                          </button>
                          {(ann.status === 'PARTIALLY_SENT' || ann.status === 'FAILED') && ann.total_failed > 0 && (
                            <button className="comm-row-btn retry" onClick={() => openRetry(ann)}>
                              <RotateCcw size={13} /> Retry
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top-up modal */}
      {topupOpen && (
        <div className="comm-overlay" onClick={() => setTopupOpen(false)}>
          <div className="comm-modal" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <h3>Top up SMS Credit</h3>
              <button className="comm-modal-x" onClick={() => setTopupOpen(false)}><X size={18} /></button>
            </div>
            <p className="comm-modal-sub">
              Pay GenesisOS securely via Paystack. Credit is applied to your school's SMS balance instantly after payment.
            </p>
            <label className="comm-label">Amount (GH₵)</label>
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
              <div className="comm-preview">
                <Globe size={15} />
                Paystack checkout opened in a new tab. Complete the payment, then click "I've Paid".
              </div>
            )}
            {topupMsg && (
              <div className={`comm-msg ${topupMsg.tone}`}>
                {topupMsg.tone === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                {topupMsg.text}
              </div>
            )}
            <div className="comm-actions">
              {!topupData ? (
                <button className="comm-btn primary" onClick={initTopup} disabled={topupBusy}>
                  {topupBusy ? <Loader2 size={15} className="spin" /> : <Wallet size={15} />} Pay with Paystack
                </button>
              ) : (
                <button className="comm-btn primary" onClick={verifyTopup} disabled={topupBusy}>
                  {topupBusy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />} I've Paid — Verify
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delivery report modal */}
      {deliverOpen && (
        <div className="comm-overlay" onClick={() => setDeliverOpen(null)}>
          <div className="comm-modal comm-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <h3>Delivery Report — {deliverOpen.title}</h3>
              <button className="comm-modal-x" onClick={() => setDeliverOpen(null)}><X size={18} /></button>
            </div>
            {dispatches.length === 0 ? (
              <div className="comm-empty"><Loader2 className="spin" size={20} /> Loading delivery records…</div>
            ) : (
              <div className="comm-table-wrap">
                <table className="comm-table">
                  <thead>
                    <tr><th>Recipient</th><th>Student(s)</th><th>Channel</th><th>Status</th><th>Detail</th></tr>
                  </thead>
                  <tbody>
                    {dispatches.map(d => (
                      <tr key={d.id}>
                        <td>{d.recipient_name}</td>
                        <td className="comm-ann-meta">{d.student_name}</td>
                        <td><span className={`comm-mini-badge ${d.channel === 'SMS' ? 'sms' : 'email'}`}>{d.channel}</span></td>
                        <td><span className={`comm-status ${d.status === 'SENT' || d.status === 'DELIVERED' ? 'success' : d.status === 'FAILED' || d.status === 'BOUNCED' ? 'danger' : 'info'}`}>{d.status}</span></td>
                        <td className="comm-ann-meta">{d.error_message || (d.sent_at ? new Date(d.sent_at).toLocaleString() : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Retry modal */}
      {retryOpen && (
        <div className="comm-overlay" onClick={() => setRetryOpen(null)}>
          <div className="comm-modal comm-modal-wide" onClick={e => e.stopPropagation()}>
            <div className="comm-modal-head">
              <h3>Retry Failed — {retryOpen.title}</h3>
              <button className="comm-modal-x" onClick={() => setRetryOpen(null)}><X size={18} /></button>
            </div>
            <p className="comm-modal-sub">Correct the contact details below and resend to only the failed recipients.</p>
            {Object.keys(retryFixes).length === 0 ? (
              <div className="comm-empty"><Loader2 className="spin" size={20} /> Loading failed deliveries…</div>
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
              <div className={`comm-msg ${retryMsg.tone}`}>
                {retryMsg.tone === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                {retryMsg.text}
              </div>
            )}
            <div className="comm-actions">
              <button className="comm-btn primary" onClick={submitRetry} disabled={retryBusy}>
                {retryBusy ? <Loader2 size={15} className="spin" /> : <RotateCcw size={15} />} Resend Failed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}