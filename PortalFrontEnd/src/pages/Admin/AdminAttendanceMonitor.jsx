import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { getAttendanceReview, dispatchAttendanceSMS } from '../../api/admin/attendance';
import { getForms } from '../../api/admin/academics';
import PremiumButton from '../../components/Common/PremiumButton';
import { PATHS } from '../../routes/paths';
import './AdminAttendanceMonitor.css';

// All three statuses are on by default per product requirement.
const ALL_STATUSES = ['PRESENT', 'ABSENT', 'LATE'];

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
  // Which statuses to include in the SMS dispatch — default ALL
  const [notifyStatuses, setNotifyStatuses] = useState(new Set(ALL_STATUSES));
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [error, setError] = useState(null);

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

  // KPI metrics based on filtered records (responds to all filters)
  const metrics = useMemo(() => {
    const present = filteredRecords.filter(r => r.status === 'PRESENT').length;
    const absent = filteredRecords.filter(r => r.status === 'ABSENT').length;
    const late = filteredRecords.filter(r => r.status === 'LATE').length;
    const smsPending = filteredRecords.filter(r => !r.sms_sent).length;
    const smsSent = filteredRecords.filter(r => r.sms_sent).length;
    return { present, absent, late, smsPending, smsSent, total: filteredRecords.length };
  }, [filteredRecords]);

  // Total pending across the whole dataset (unfiltered) — used for "Notify Parents (N)" count
  // so the number is accurate regardless of what filter the admin has active in the table view.
  const totalSchoolPending = useMemo(() => {
    return records.filter(r => !r.sms_sent && notifyStatuses.has(r.status)).length;
  }, [records, notifyStatuses]);

  const toggleNotifyStatus = (status) => {
    setNotifyStatuses(prev => {
      const next = new Set(prev);
      if (next.has(status)) {
        // Keep at least one selected
        if (next.size > 1) next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  // Handle SMS Dispatch
  const handleDispatch = async () => {
    if (totalSchoolPending === 0) {
      Swal.fire({
        icon: 'info',
        title: 'All Caught Up',
        text: 'All selected-status students for today have already received SMS notifications.',
        confirmButtonColor: '#4f46e5'
      });
      return;
    }

    const statusLabels = [...notifyStatuses].join(', ');
    const result = await Swal.fire({
      title: 'Dispatch Attendance SMS?',
      html: `
        <div style="text-align: left; font-size: 0.95rem; line-height: 1.6;">
          <p>Sending to <strong>${totalSchoolPending}</strong> parent(s) for statuses: <strong>${statusLabels}</strong>.</p>
          <ul style="margin: 0.5rem 0 0.5rem 1.2rem; color: #6b7280;">
            <li>Present: <strong>${records.filter(r => r.status === 'PRESENT' && !r.sms_sent).length}</strong> pending</li>
            <li>Absent: <strong>${records.filter(r => r.status === 'ABSENT' && !r.sms_sent).length}</strong> pending</li>
            <li>Late: <strong>${records.filter(r => r.status === 'LATE' && !r.sms_sent).length}</strong> pending</li>
            <li>Already Notified: <strong>${records.filter(r => r.sms_sent).length}</strong> (skipped)</li>
          </ul>
          ${selectedForm ? `<p><em>Scoped to class: <strong>${selectedForm}</strong></em></p>` : ''}
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#6b7280',
      confirmButtonText: `Send to ${totalSchoolPending} Parent${totalSchoolPending === 1 ? '' : 's'}`,
      cancelButtonText: 'Cancel'
    });

    if (!result.isConfirmed) return;

    setDispatching(true);
    let totalDispatched = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    
    // Setup a progress toast
    Swal.fire({
      title: 'Dispatching...',
      html: `Please wait. Sent <b>0</b> / ${totalSchoolPending} messages.<br/><br/><small>Do not close this page.</small>`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    try {
      const payloadBase = {
        statuses: [...notifyStatuses],
        // BUG-3 FIX: send the class filter so the backend scopes the dispatch correctly
        ...(selectedForm ? { form: selectedForm } : {}),
        limit: 50
      };

      let remaining = totalSchoolPending;
      
      while (remaining > 0) {
        const response = await dispatchAttendanceSMS(payloadBase);
        
        totalDispatched += (response.dispatched_count || 0);
        totalSkipped += (response.skipped_no_phone || 0);
        totalFailed += (response.failed_api || 0);
        remaining = response.remaining_count;
        
        // Update Swal dialog
        const swalHtml = Swal.getHtmlContainer();
        if (swalHtml) {
          swalHtml.innerHTML = `Please wait. Sent <b>${totalDispatched}</b> messages.<br/>${remaining > 0 ? `Remaining: ${remaining}` : 'Finalizing...'}<br/><br/><small>Do not close this page.</small>`;
        }
        
        // Safety break if the backend didn't decrement properly to prevent infinite loops
        if (remaining > 0 && (response.dispatched_count + response.skipped_no_phone + response.failed_api === 0)) {
           break;
        }
      }

      let msg = `Sent ${totalDispatched} attendance SMS notification(s) to parents.`;
      if (totalSkipped > 0 || totalFailed > 0) {
        msg += `<br/><br/><small style="color: #ef4444;">Note: ${totalSkipped} skipped (no phone number), ${totalFailed} failed API.</small>`;
      }

      await Swal.fire({
        icon: 'success',
        title: 'Dispatch Completed',
        html: msg,
        confirmButtonColor: '#4f46e5'
      });
      fetchRecords(selectedDate);
    } catch (err) {
      if (totalDispatched > 0) {
        Swal.fire({
          icon: 'warning',
          title: 'Dispatch Interrupted',
          text: `Sent ${totalDispatched} messages before encountering an error: ${err?.data?.detail || err?.message || 'Network failure'}. Please resume to finish.`,
          confirmButtonColor: '#f59e0b'
        });
      } else {
        Swal.fire({
          icon: 'error',
          title: 'Dispatch Failed',
          text: err?.data?.detail || err?.message || 'An error occurred during SMS dispatch.',
          confirmButtonColor: '#ef4444'
        });
      }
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
            <h1>Daily Attendance Monitor</h1>
            <p>Review student attendance and trigger parent notifications.</p>
          </div>
        </div>

        <div className="header-actions">
          <PremiumButton 
            variant="primary" 
            onClick={handleDispatch}
            disabled={dispatching || totalSchoolPending === 0}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Send size={16} />
            <span>{dispatching ? 'Dispatching...' : `Notify Parents (${totalSchoolPending})`}</span>
          </PremiumButton>
        </div>
      </div>

      {/* Metrics Row — all KPIs respond to the active filters */}
      <div className="monitor-metrics-row">
        <div className="metric-pill metric-total">
          <div className="pill-icon"><Users size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.total}</span>
            <span className="pill-lbl">Records Loaded</span>
          </div>
        </div>

        <div className="metric-pill metric-present">
          <div className="pill-icon"><UserCheck size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.present}</span>
            <span className="pill-lbl">Present</span>
          </div>
        </div>

        <div className="metric-pill metric-absent">
          <div className="pill-icon"><AlertCircle size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.absent}</span>
            <span className="pill-lbl">Marked Absent</span>
          </div>
        </div>

        <div className="metric-pill metric-late">
          <div className="pill-icon"><Clock size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.late}</span>
            <span className="pill-lbl">Marked Late</span>
          </div>
        </div>

        <div className="metric-pill metric-pending">
          <div className="pill-icon"><Send size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.smsPending}</span>
            <span className="pill-lbl">SMS Pending</span>
          </div>
        </div>

        <div className="metric-pill metric-sent">
          <div className="pill-icon"><CheckCircle2 size={20} /></div>
          <div className="pill-info">
            <span className="pill-val">{metrics.smsSent}</span>
            <span className="pill-lbl">SMS Sent Today</span>
          </div>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="monitor-filters-card">
        <div className="filters-grid">
          <div className="filter-group date-picker-group">
            <label><Calendar size={15} /> Date</label>
            <input 
              type="date" 
              value={selectedDate} 
              onChange={(e) => setSelectedDate(e.target.value)}
              className="monitor-input"
            />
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
              className="refresh-btn"
              onClick={() => fetchRecords(selectedDate)}
              title="Refresh attendance records"
            >
              <RefreshCw size={16} className={loading ? 'spinning' : ''} />
            </button>
          </div>
        </div>

        {/* Notify-status toggles — controls which statuses the dispatch button targets */}
        <div className="notify-status-row">
          <span className="notify-status-label">Notify for:</span>
          {ALL_STATUSES.map(s => (
            <button
              key={s}
              className={`notify-status-chip ${s.toLowerCase()} ${notifyStatuses.has(s) ? 'active' : ''}`}
              onClick={() => toggleNotifyStatus(s)}
              title={`${notifyStatuses.has(s) ? 'Exclude' : 'Include'} ${s} in dispatch`}
            >
              {s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
          <span className="notify-status-hint">
            {totalSchoolPending} parent{totalSchoolPending === 1 ? '' : 's'} pending
          </span>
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
            <button className="retry-btn" onClick={() => fetchRecords(selectedDate)}>Retry</button>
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
          <div className="table-responsive">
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
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec, index) => (
                  <tr key={rec.id || index}>
                    <td className="row-num">{index + 1}</td>
                    <td className="student-name">
                      <strong>{rec.student_name}</strong>
                    </td>
                    <td className="adm-no">{rec.admission_number || '—'}</td>
                    <td><span className="form-badge">{rec.form_name}</span></td>
                    <td>
                      <span className={`status-pill ${rec?.status ? rec.status.toLowerCase() : 'unknown'}`}>
                        {rec?.status === 'ABSENT' ? 'Absent' : rec?.status === 'LATE' ? 'Late' : rec?.status === 'PRESENT' ? 'Present' : 'Unknown'}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
