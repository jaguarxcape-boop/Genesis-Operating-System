import React, { useState, useEffect, useCallback, useRef } from 'react';
import { apiGet, apiPost } from '../../api/auth/client';
import { 
  AlertTriangle, 
  Gavel, 
  FileText, 
  CheckCircle2, 
  XCircle, 
  Plus, 
  Search, 
  Filter, 
  Calendar, 
  DollarSign, 
  AlertCircle, 
  Loader2,
  Users,
  Clock,
  Zap,
  UserCheck,
  X,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Hash,
  BookOpen
} from 'lucide-react';
import PremiumButton from '../../components/Common/PremiumButton';
import ConductPointsGuide from './ConductPointsGuide';
import './AdminCommon.css';
import './DisciplinaryManager.css';

// ─── Quick-Log Infraction Templates ─────────────────────────────────────────
const INFRACTION_TEMPLATES = [
  { id: 'lateness',   icon: '⏰', label: 'Lateness',           title: 'Late to School / Assembly',       description: 'Student arrived late to morning assembly or class.', severity: 'MINOR', infraction_type: 'LATENESS' },
  { id: 'uniform',    icon: '👔', label: 'Uniform',            title: 'Uniform Violation',               description: 'Student was not properly dressed in approved school uniform.', severity: 'MINOR', infraction_type: 'UNIFORM' },
  { id: 'phone',      icon: '📱', label: 'Phone Usage',        title: 'Unauthorized Phone Usage',        description: 'Student was caught using a mobile phone during school hours.', severity: 'MODERATE', infraction_type: 'PHONE_USE' },
  { id: 'disruptive', icon: '🗣️', label: 'Class Disruption',   title: 'Disruptive Behavior in Class',    description: 'Student was disruptive during teaching hours, disturbing the learning environment.', severity: 'MODERATE', infraction_type: 'DISRUPTION' },
  { id: 'skipping',   icon: '🚪', label: 'Skipping Class',     title: 'Skipping Class / Truancy',        description: 'Student was absent from class without authorization.', severity: 'MAJOR', infraction_type: 'TRUANCY' },
  { id: 'fighting',   icon: '👊', label: 'Fighting',           title: 'Physical Altercation / Fighting', description: 'Student was involved in a physical fight on school premises.', severity: 'SEVERE', infraction_type: 'FIGHTING' },
  { id: 'theft',      icon: '🔒', label: 'Theft',              title: 'Theft of School/Student Property', description: 'Student was found to have stolen property belonging to the school or another student.', severity: 'SEVERE', infraction_type: 'THEFT' },
  { id: 'custom',     icon: '✏️', label: 'Custom',             title: '',                                description: '', severity: 'MINOR', infraction_type: 'CUSTOM' },
];

const SCHOOL_LOCATIONS = [
  'Assembly Grounds', 'Classroom Block A', 'Classroom Block B', 'Classroom Block C',
  'Science Laboratory', 'Computer Lab', 'Library', 'Staff Room', 'Administration Block',
  'Sports Field', 'Dining Hall / Canteen', 'School Compound', 'School Gate', 'Dormitory', 'Other'
];

export default function DisciplinaryManager() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  
  // Pagination State
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ─── Log Mode State ──────────────────────────────────────────────────────
  const [logMode, setLogMode] = useState(null); // null | 'single' | 'batch'
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  
  // Student Search
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]); // batch mode: array
  const searchTimeout = useRef(null);
  
  // Modal States
  const [showLogModal, setShowLogModal] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [activeIncident, setActiveIncident] = useState(null);
  
  // Tab State
  const [activeTab, setActiveTab] = useState('incidents'); // 'incidents' | 'appeals' | 'merits' | 'analytics'
  
  // Appeals State
  const [appeals, setAppeals] = useState([]);
  const [loadingAppeals, setLoadingAppeals] = useState(false);
  const [showResolveAppealModal, setShowResolveAppealModal] = useState(false);
  const [activeAppeal, setActiveAppeal] = useState(null);
  const [appealResolveForm, setAppealResolveForm] = useState({
    status: 'APPROVED',
    committee_remarks: ''
  });

  // Merits State
  const [merits, setMerits] = useState([]);
  const [loadingMerits, setLoadingMerits] = useState(false);
  const [showLogMeritModal, setShowLogMeritModal] = useState(false);
  const [meritForm, setMeritForm] = useState({
    student: null,
    points: 1,
    reason: '',
    term: ''
  });

  // Analytics State
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Form States
  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    severity: 'MINOR',
    location: '',
    incident_date: new Date().toISOString().split('T')[0],
    infraction_type: 'CUSTOM'
  });
  
  const [resolveForm, setResolveForm] = useState({
    demerits: 0,
    surcharge: 0.0,
    sanction: 'NONE',
    is_served: false,
    override_justification: ''
  });

  const [notification, setNotification] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAppeals = async () => {
    try {
      setLoadingAppeals(true);
      const res = await apiGet('/admin/students/appeal-tasks/');
      setAppeals(Array.isArray(res) ? res : res?.results || []);
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load appeals.' });
    } finally {
      setLoadingAppeals(false);
    }
  };

  const loadMerits = async () => {
    try {
      setLoadingMerits(true);
      const res = await apiGet('/admin/students/conduct-transactions/');
      const dataArray = Array.isArray(res) ? res : res?.results || [];
      const filtered = dataArray.filter(t => t.points > 0);
      setMerits(filtered);
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load merits ledger.' });
    } finally {
      setLoadingMerits(false);
    }
  };

  const loadAnalytics = async () => {
    try {
      setLoadingAnalytics(true);
      const res = await apiGet('/admin/students/disciplinary/analytics/');
      setAnalyticsData(res);
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load conduct analytics.' });
    } finally {
      setLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'appeals') {
      loadAppeals();
    } else if (activeTab === 'merits') {
      loadMerits();
    } else if (activeTab === 'analytics') {
      loadAnalytics();
    }
  }, [activeTab]);

  const handleResolveAppeal = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiPost(`/admin/students/appeal-tasks/${activeAppeal.id}/resolve/`, {
        status: appealResolveForm.status,
        committee_remarks: appealResolveForm.committee_remarks
      });
      setNotification({ type: 'success', message: 'Appeal resolved successfully.' });
      setShowResolveAppealModal(false);
      loadAppeals();
      loadIncidents();
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Failed to resolve appeal.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogMeritSubmit = async (e) => {
    e.preventDefault();
    if (!meritForm.student) {
      setNotification({ type: 'error', message: 'Please select a student.' });
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/admin/students/conduct-transactions/log-merit/', {
        student: meritForm.student.id,
        points: meritForm.points,
        reason: meritForm.reason,
        term: meritForm.term || meritForm.student.active_term_id || 1
      });
      setNotification({ type: 'success', message: 'Merit points logged successfully.' });
      setShowLogMeritModal(false);
      setMeritForm({ student: null, points: 1, reason: '', term: '' });
      loadMerits();
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Failed to log merit points.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Debounced search for incidents list
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(handler);
  }, [search]);

  // Load incidents when filters, page, or debounced search changes
  useEffect(() => {
    loadIncidents();
  }, [page, debouncedSearch, severityFilter, statusFilter]);

  // Debounced student search
  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (studentSearch.trim().length > 1) {
      searchTimeout.current = setTimeout(() => searchStudents(), 300);
    } else {
      setStudents([]);
    }
    return () => { if (searchTimeout.current) clearTimeout(searchTimeout.current); };
  }, [studentSearch]);

  // Auto-dismiss notifications
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const loadIncidents = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams({
        page: page,
        search: debouncedSearch,
        severity: severityFilter,
        status: statusFilter
      });
      const res = await apiGet(`/admin/students/disciplinary/?${queryParams.toString()}`);
      if (res && res.results) {
        setIncidents(res.results);
        setTotalCount(res.count || 0);
        setTotalPages(Math.ceil((res.count || 0) / 50) || 1);
      } else if (Array.isArray(res)) {
        setIncidents(res);
        setTotalCount(res.length);
        setTotalPages(1);
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load disciplinary records.' });
    } finally {
      setLoading(false);
    }
  };

  const searchStudents = async () => {
    try {
      const res = await apiGet(`/admin/students/profiles/?search=${studentSearch}`);
      if (res.results) {
        setStudents(res.results);
      } else if (Array.isArray(res)) {
        setStudents(res);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // ─── Template Selection ────────────────────────────────────────────────────
  const selectTemplate = (template) => {
    setSelectedTemplate(template);
    if (template.id !== 'custom') {
      setNewIncident(prev => ({
        ...prev,
        title: template.title,
        description: template.description,
        severity: template.severity,
        infraction_type: template.infraction_type || 'CUSTOM'
      }));
    } else {
      setNewIncident(prev => ({
        ...prev,
        title: '',
        description: '',
        severity: 'MINOR',
        infraction_type: 'CUSTOM'
      }));
    }
  };

  // ─── Student Selection (Single & Batch) ────────────────────────────────────
  const addStudent = (student) => {
    if (logMode === 'batch') {
      if (!selectedStudents.find(s => s.id === student.id)) {
        setSelectedStudents(prev => [...prev, student]);
      }
    } else {
      setSelectedStudents([student]);
    }
    setStudentSearch('');
    setStudents([]);
  };

  const removeStudent = (studentId) => {
    setSelectedStudents(prev => prev.filter(s => s.id !== studentId));
  };

  // ─── Quick Date Helpers ────────────────────────────────────────────────────
  const setDateToday = () => {
    setNewIncident(prev => ({ ...prev, incident_date: new Date().toISOString().split('T')[0] }));
  };
  const setDateYesterday = () => {
    const d = new Date(); d.setDate(d.getDate() - 1);
    setNewIncident(prev => ({ ...prev, incident_date: d.toISOString().split('T')[0] }));
  };

  // ─── Submit Incident(s) ────────────────────────────────────────────────────
  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (selectedStudents.length === 0) {
      setNotification({ type: 'error', message: 'Please select at least one student.' });
      return;
    }
    if (!newIncident.title.trim()) {
      setNotification({ type: 'error', message: 'Please provide an incident title.' });
      return;
    }
    
    setSubmitting(true);
    try {
      const studentIds = selectedStudents.map(s => s.id);
      const representativeStudent = selectedStudents[0];
      const payload = {
        students: studentIds,
        term: representativeStudent.active_term_id || 1,
        form: representativeStudent.form || 1,
        title: newIncident.title,
        description: newIncident.description,
        severity: newIncident.severity,
        location: newIncident.location,
        incident_date: newIncident.incident_date,
        infraction_type: newIncident.infraction_type || 'CUSTOM'
      };
      
      await apiPost('/admin/students/disciplinary/bulk-log/', payload);
      
      const successCount = studentIds.length;
      const noun = successCount === 1 ? 'incident' : 'incidents';
      setNotification({ type: 'success', message: `${successCount} ${noun} logged successfully.` });
      closeLogModal();
      loadIncidents();
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to log disciplinary incident.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveIncident = async (e) => {
    e.preventDefault();
    
    const INFRACTION_RANGES = {
      LATENESS: { min: 1, max: 3 },
      UNIFORM: { min: 1, max: 3 },
      PHONE_USE: { min: 4, max: 8 },
      DISRUPTION: { min: 4, max: 8 },
      TRUANCY: { min: 9, max: 15 },
      FIGHTING: { min: 16, max: 30 },
      THEFT: { min: 16, max: 30 },
      ASSAULT: { min: 31, max: 100 },
      CUSTOM: { min: 0, max: 100 }
    };

    const infType = activeIncident?.infraction_type || 'CUSTOM';
    const range = INFRACTION_RANGES[infType] || { min: 0, max: 100 };
    const demVal = parseInt(resolveForm.demerits || 0);
    const outsideRange = demVal < range.min || demVal > range.max;
    
    if (outsideRange && !resolveForm.override_justification.trim()) {
      setNotification({ type: 'error', message: 'Override justification is required when assigning demerits outside the GES-recommended range.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        demerits: resolveForm.demerits,
        surcharge: resolveForm.surcharge,
        sanction: resolveForm.sanction,
        is_served: resolveForm.is_served,
        override_justification: resolveForm.override_justification
      };
      
      await apiPost(`/admin/students/disciplinary/${activeIncident.id}/resolve/`, payload);
      setNotification({ type: 'success', message: 'Incident resolved and logged to conduct ledger.' });
      setShowResolveModal(false);
      loadIncidents();
    } catch (err) {
      setNotification({ type: 'error', message: err.message || 'Failed to resolve incident.' });
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Modal Controls ────────────────────────────────────────────────────────
  const openLogModal = (mode) => {
    setLogMode(mode);
    setShowLogModal(true);
    setSelectedTemplate(null);
    setSelectedStudents([]);
    setStudentSearch('');
    setNewIncident({
      title: '',
      description: '',
      severity: 'MINOR',
      location: '',
      incident_date: new Date().toISOString().split('T')[0]
    });
  };

  const closeLogModal = () => {
    setShowLogModal(false);
    setLogMode(null);
    setSelectedTemplate(null);
    setSelectedStudents([]);
    setStudentSearch('');
  };

  // ─── Filters ───────────────────────────────────────────────────────────────
  const filteredIncidents = incidents;

  // ─── Stats ─────────────────────────────────────────────────────────────────
  const stats = {
    total: totalCount,
    reported: incidents.filter(i => i.status === 'REPORTED').length,
    investigating: incidents.filter(i => i.status === 'UNDER_INVESTIGATION').length,
    resolved: incidents.filter(i => i.status === 'RESOLVED').length,
    severe: incidents.filter(i => ['MAJOR', 'SEVERE'].includes(i.severity) && i.status !== 'RESOLVED').length,
  };

  return (
    <div className="disciplinary-container">
      {/* ─── Header ──────────────────────────────────────────────────────── */}
      <div className="disciplinary-header-bar">
        <div className="title-section">
          <Gavel className="header-icon" />
          <div>
            <h1>Disciplinary & Conduct Registry</h1>
            <p className="subtitle">Monitor student incidents, assign sanctions, and manage conduct standings.</p>
          </div>
        </div>
        <div className="header-actions">
          <PremiumButton variant="ghost" onClick={() => setShowGuide(true)}>
            <BookOpen size={16} /> How Points Work
          </PremiumButton>
          {/* <PremiumButton variant="secondary" onClick={() => openLogModal('batch')}>
            <Users size={16} /> Batch Log
          </PremiumButton> */}
          <PremiumButton variant="primary" onClick={() => openLogModal('single')}>
            <Plus size={16} /> Log Incident
          </PremiumButton>
        </div>
      </div>

      {/* ─── Notification Toast (Fixed top-right, always visible) ─────── */}
      {notification && (
        <div className="notification-toast-fixed">
          <div className={`notification-toast ${notification.type}`}>
            {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{notification.message}</span>
            <button className="close-toast" onClick={() => setNotification(null)}>×</button>
          </div>
        </div>
      )}

      {/* ─── Summary Stats ───────────────────────────────────────────────── */}
      <div className="stats-strip">
        <div className="stat-pill">
          <FileText size={15} />
          {loading ? <div className="animate-pulse" style={{width: '30px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="stat-value">{stats.total}</span>}
          <span className="stat-label">Total</span>
        </div>
        <div className="stat-pill stat-reported">
          <Clock size={15} />
          {loading ? <div className="animate-pulse" style={{width: '30px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="stat-value">{stats.reported}</span>}
          <span className="stat-label">Pending</span>
        </div>
        <div className="stat-pill stat-investigating">
          <Search size={15} />
          {loading ? <div className="animate-pulse" style={{width: '30px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="stat-value">{stats.investigating}</span>}
          <span className="stat-label">Investigating</span>
        </div>
        <div className="stat-pill stat-resolved">
          <CheckCircle2 size={15} />
          {loading ? <div className="animate-pulse" style={{width: '30px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="stat-value">{stats.resolved}</span>}
          <span className="stat-label">Resolved</span>
        </div>
        <div className="stat-pill stat-severe">
          <AlertTriangle size={15} />
          {loading ? <div className="animate-pulse" style={{width: '30px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="stat-value">{stats.severe}</span>}
          <span className="stat-label">Active Severe</span>
        </div>
      </div>

      {/* ─── Tabs Navigation ──────────────────────────────────────────────── */}
      <div className="disciplinary-tabs-row" style={{ display: 'flex', gap: '0.8rem', marginBottom: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '0.5rem' }}>
        <button 
          type="button" 
          className={`disciplinary-tab-btn ${activeTab === 'incidents' ? 'active' : ''}`} 
          onClick={() => setActiveTab('incidents')}
          style={{ background: 'transparent', border: 'none', color: activeTab === 'incidents' ? 'var(--genesis-gold)' : 'rgba(255,255,255,0.6)', borderBottom: activeTab === 'incidents' ? '2px solid var(--genesis-gold)' : 'none', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem' }}
        >
          📋 Incidents List
        </button>
        <button 
          type="button" 
          className={`disciplinary-tab-btn ${activeTab === 'appeals' ? 'active' : ''}`} 
          onClick={() => setActiveTab('appeals')}
          style={{ background: 'transparent', border: 'none', color: activeTab === 'appeals' ? 'var(--genesis-gold)' : 'rgba(255,255,255,0.6)', borderBottom: activeTab === 'appeals' ? '2px solid var(--genesis-gold)' : 'none', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem' }}
        >
          ⚖️ Appeals Queue {appeals.filter(a => a.status === 'PENDING').length > 0 && <span style={{ background: 'var(--color-danger)', color: '#fff', fontSize: '0.75rem', padding: '0.1rem 0.4rem', borderRadius: '50%', marginLeft: '0.3rem' }}>{appeals.filter(a => a.status === 'PENDING').length}</span>}
        </button>
        <button 
          type="button" 
          className={`disciplinary-tab-btn ${activeTab === 'merits' ? 'active' : ''}`} 
          onClick={() => setActiveTab('merits')}
          style={{ background: 'transparent', border: 'none', color: activeTab === 'merits' ? 'var(--genesis-gold)' : 'rgba(255,255,255,0.6)', borderBottom: activeTab === 'merits' ? '2px solid var(--genesis-gold)' : 'none', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem' }}
        >
          🌟 Merit Logs
        </button>
        <button 
          type="button" 
          className={`disciplinary-tab-btn ${activeTab === 'analytics' ? 'active' : ''}`} 
          onClick={() => setActiveTab('analytics')}
          style={{ background: 'transparent', border: 'none', color: activeTab === 'analytics' ? 'var(--genesis-gold)' : 'rgba(255,255,255,0.6)', borderBottom: activeTab === 'analytics' ? '2px solid var(--genesis-gold)' : 'none', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem' }}
        >
          📊 Analytics & Reports
        </button>
      </div>

      {/* ─── Incidents List Tab ───────────────────────────────────────────── */}
      {activeTab === 'incidents' && (
        <>
          {/* ─── Filter and Search Panel ─────────────────────────────────────── */}
          <div className="filter-panel-card">
            <div className="search-box">
              <Search size={18} />
              <input 
                type="text" 
                placeholder="Search by student, admission #, or incident..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="filters-row">
              <div className="filter-group">
                <Filter size={14} />
                <select value={severityFilter} onChange={(e) => { setSeverityFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Severities</option>
                  <option value="MINOR">Minor</option>
                  <option value="MODERATE">Moderate</option>
                  <option value="MAJOR">Major</option>
                  <option value="SEVERE">Severe</option>
                  <option value="EXPULSION_LEVEL">Expulsion Level</option>
                </select>
              </div>

              <div className="filter-group">
                <Filter size={14} />
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Statuses</option>
                  <option value="REPORTED">Reported</option>
                  <option value="UNDER_INVESTIGATION">Under Investigation</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="APPEALED">Appealed</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="incident-grid">
              {[1, 2, 3, 4, 5, 6].map(i => (
                <div key={i} className="incident-card animate-pulse" style={{ border: '1px solid var(--border-glass)', background: 'var(--glass-bg)', display: 'flex', flexDirection: 'column' }}>
                  <div className="incident-card-header" style={{ padding: '1rem', borderBottom: '1px solid var(--border-glass)', display: 'flex', gap: '0.5rem' }}>
                    <div style={{ width: '60px', height: '20px', background: 'var(--border-glass)', borderRadius: '6px' }}></div>
                    <div style={{ width: '80px', height: '20px', background: 'var(--border-glass)', borderRadius: '6px' }}></div>
                  </div>
                  <div className="incident-card-body" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', flex: 1 }}>
                    <div style={{ width: '80%', height: '24px', background: 'var(--border-glass)', borderRadius: '4px' }}></div>
                    <div style={{ width: '100%', height: '16px', background: 'var(--border-glass)', borderRadius: '4px' }}></div>
                    <div style={{ width: '90%', height: '16px', background: 'var(--border-glass)', borderRadius: '4px' }}></div>
                    <div style={{ width: '50%', height: '20px', background: 'var(--border-glass)', borderRadius: '4px', marginTop: '0.5rem' }}></div>
                  </div>
                  <div className="incident-card-footer" style={{ padding: '1rem', borderTop: '1px solid var(--border-glass)', display: 'flex', justifyContent: 'space-between' }}>
                    <div style={{ width: '120px', height: '14px', background: 'var(--border-glass)', borderRadius: '4px' }}></div>
                    <div style={{ width: '80px', height: '32px', background: 'var(--border-glass)', borderRadius: '8px' }}></div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredIncidents.length === 0 ? (
            <div className="empty-state-card">
              <AlertTriangle size={48} className="warn-icon" />
              <h3>No Incidents Registered</h3>
              <p>All students are in good standing! Tap "Log Incident" to register a new conduct report.</p>
            </div>
          ) : (
            <>
              <div className="incident-grid">
                {filteredIncidents.map(inc => (
                  <div key={inc.id} className="incident-card">
                    <div className="incident-card-header">
                      <span className={`badge severity-${inc.severity.toLowerCase()}`}>
                        {inc.severity_display}
                      </span>
                      <span className={`badge status-${inc.status.toLowerCase()}`}>
                        {inc.status_display}
                      </span>
                    </div>
                    <div className="incident-card-body">
                      <h3>{inc.title}</h3>
                      <p className="description">{inc.description}</p>
                      <div className="student-badge-info">
                        <Users size={14} />
                        <span>{inc.student_name} ({inc.admission_number}) — {inc.form_name}</span>
                      </div>
                      <div className="meta-info">
                        <span><strong>Location:</strong> {inc.location || 'N/A'}</span>
                        <span><strong>Date:</strong> {inc.incident_date}</span>
                      </div>
                      {inc.surcharge_amount > 0 && (
                        <div className="surcharge-info">
                          <DollarSign size={14} />
                          <span>Surcharge: GH₵{inc.surcharge_amount} ({inc.billing_status_display})</span>
                        </div>
                      )}
                      {inc.override_justification && (
                        <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#fca5a5', background: 'rgba(239, 68, 68, 0.05)', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid rgba(239,68,68,0.1)' }}>
                          ⚠️ Justification: {inc.override_justification}
                        </div>
                      )}
                    </div>
                    <div className="incident-card-footer">
                      <div className="reporter">Reported by: {inc.reported_by_name}</div>
                      {inc.status !== 'RESOLVED' && inc.status !== 'DISMISSED' && (
                        <PremiumButton 
                          variant="secondary" 
                          onClick={() => {
                            setActiveIncident(inc);
                            setResolveForm({ demerits: 0, surcharge: 0.0, sanction: 'NONE', is_served: false, override_justification: '' });
                            setShowResolveModal(true);
                          }}
                        >
                          Resolve
                        </PremiumButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* ─── Pagination Controls ─────────────────────────────────────── */}
              {totalPages > 1 && (
                <div className="pagination-controls">
                  <button 
                    className="pagination-btn" 
                    onClick={() => setPage(p => Math.max(1, p - 1))} 
                    disabled={page <= 1}
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>
                  <span className="pagination-info">
                    Page {page} of {totalPages} ({totalCount} total)
                  </span>
                  <button 
                    className="pagination-btn" 
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))} 
                    disabled={page >= totalPages}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ─── Appeals Queue Tab ───────────────────────────────────────────── */}
      {activeTab === 'appeals' && (
        <div className="appeals-panel" style={{ padding: '1.5rem', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <h3 style={{ margin: '0 0 1rem 0' }}>Disciplinary Appeals Tasks</h3>
          {loadingAppeals ? (
            <div className="loading-container" style={{ textAlign: 'center', padding: '2rem' }}>
              <Loader2 className="spinner" size={30} />
              <p>Fetching appeals queue...</p>
            </div>
          ) : appeals.length === 0 ? (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '3rem' }}>
              <p style={{ color: 'rgba(255,255,255,0.5)' }}>No appeal review tasks registered.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="portal-table table-glass" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <th style={{ padding: '0.8rem' }}>Student</th>
                    <th style={{ padding: '0.8rem' }}>Admission #</th>
                    <th style={{ padding: '0.8rem' }}>Incident</th>
                    <th style={{ padding: '0.8rem' }}>Reason for Appeal</th>
                    <th style={{ padding: '0.8rem' }}>Status</th>
                    <th style={{ padding: '0.8rem' }}>Date Submitted</th>
                    <th style={{ padding: '0.8rem' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {appeals.map(app => (
                    <tr key={app.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '0.8rem' }}>{app.student_name}</td>
                      <td style={{ padding: '0.8rem' }}>{app.admission_number}</td>
                      <td style={{ padding: '0.8rem' }}>{app.incident_title}</td>
                      <td style={{ padding: '0.8rem', maxWrap: '300px' }}><em>"{app.appeal_reason}"</em></td>
                      <td style={{ padding: '0.8rem' }}>
                        <span className={`badge appeal-status-badge ${app.status.toLowerCase()}`}>
                          {app.status_display}
                        </span>
                      </td>
                      <td style={{ padding: '0.8rem' }}>{new Date(app.created_at).toLocaleDateString()}</td>
                      <td style={{ padding: '0.8rem' }}>
                        {app.status === 'PENDING' ? (
                          <button 
                            type="button"
                            className="btn-appeal-mini"
                            onClick={() => {
                              setActiveAppeal(app);
                              setAppealResolveForm({ status: 'APPROVED', committee_remarks: '' });
                              setShowResolveAppealModal(true);
                            }}
                          >
                            Review Appeal
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.4)' }}>Resolved by {app.resolved_by_name}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Merit Logs Tab ──────────────────────────────────────────────── */}
      {activeTab === 'merits' && (
        <div className="merits-panel" style={{ padding: '1.5rem', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <h3 style={{ margin: 0 }}>Merit Transactions Ledger</h3>
            <PremiumButton variant="primary" onClick={() => setShowLogMeritModal(true)}>
              <Plus size={14} /> Log Merit Points
            </PremiumButton>
          </div>

          {loadingMerits ? (
            <div className="loading-container" style={{ textAlign: 'center', padding: '2rem' }}>
              <Loader2 className="spinner" size={30} />
              <p>Syncing merits records...</p>
            </div>
          ) : merits.length === 0 ? (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '3rem' }}>
              <p style={{ color: 'rgba(255,255,255,0.5)' }}>No positive behaviors logged this term yet.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="portal-table table-glass" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <th style={{ padding: '0.8rem' }}>Student</th>
                    <th style={{ padding: '0.8rem' }}>Admission #</th>
                    <th style={{ padding: '0.8rem' }}>Points</th>
                    <th style={{ padding: '0.8rem' }}>Behavior Contribution</th>
                    <th style={{ padding: '0.8rem' }}>Recorded By</th>
                    <th style={{ padding: '0.8rem' }}>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {merits.map(m => (
                    <tr key={m.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '0.8rem' }}>{m.student_name}</td>
                      <td style={{ padding: '0.8rem' }}>{m.admission_number}</td>
                      <td style={{ padding: '0.8rem', color: '#10b981', fontWeight: '700' }}>+{m.points}</td>
                      <td style={{ padding: '0.8rem' }}>{m.reason}</td>
                      <td style={{ padding: '0.8rem' }}>{m.recorded_by_name}</td>
                      <td style={{ padding: '0.8rem' }}>{new Date(m.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Analytics & Reports Tab ─────────────────────────────────────── */}
      {activeTab === 'analytics' && (
        <div className="analytics-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <h3 style={{ margin: 0 }}>Institutional Conduct Analytics</h3>
            <button 
              type="button"
              className="btn-appeal-mini"
              onClick={() => window.open('/api/admin/students/disciplinary/export-report/', '_blank')}
              style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.2)', padding: '0.6rem 1.2rem', borderRadius: '6px', fontSize: '0.85rem' }}
            >
              📥 Export CSV Report
            </button>
          </div>

          {loadingAnalytics ? (
            <div className="loading-container" style={{ textAlign: 'center', padding: '2rem' }}>
              <Loader2 className="spinner" size={30} />
              <p>Analyzing behavior records...</p>
            </div>
          ) : !analyticsData ? (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '3rem' }}>
              <p style={{ color: 'rgba(255,255,255,0.5)' }}>No data available for the active term.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
              {/* Top Offenses */}
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px', padding: '1.5rem' }}>
                <h4 style={{ margin: '0 0 1rem 0', color: '#fca5a5' }}>🔥 Top 5 Most Common Offenses</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {analyticsData.top_offenses?.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)' }}>{item.infraction_type}</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 'bold', background: 'rgba(239,68,68,0.1)', color: '#f87171', padding: '0.1rem 0.5rem', borderRadius: '4px' }}>{item.count} logs</span>
                    </div>
                  ))}
                  {analyticsData.top_offenses?.length === 0 && <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.4)', italic: true }}>No records registered.</p>}
                </div>
              </div>

              {/* Sanctions Applied */}
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px', padding: '1.5rem' }}>
                <h4 style={{ margin: '0 0 1rem 0', color: '#93c5fd' }}>⚖️ Sanctions Applied Distribution</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {analyticsData.sanctions_distribution?.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)' }}>{item.sanction_type}</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 'bold', background: 'rgba(147,197,253,0.1)', color: '#60a5fa', padding: '0.1rem 0.5rem', borderRadius: '4px' }}>{item.count} logs</span>
                    </div>
                  ))}
                  {analyticsData.sanctions_distribution?.length === 0 && <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.4)', italic: true }}>No sanctions logged.</p>}
                </div>
              </div>

              {/* Form Averages */}
              <div style={{ gridColumn: '1 / -1', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px', padding: '1.5rem' }}>
                <h4 style={{ margin: '0 0 1.25rem 0' }}>📉 Average Conduct Score by Form/Class</h4>
                <div style={{ overflowX: 'auto' }}>
                  <table className="portal-table table-glass" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                        <th style={{ padding: '0.8rem' }}>Form</th>
                        <th style={{ padding: '0.8rem' }}>Average Term Conduct Score</th>
                        <th style={{ padding: '0.8rem' }}>Status Standing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analyticsData.form_averages?.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          <td style={{ padding: '0.8rem' }}>{item.form__name}</td>
                          <td style={{ padding: '0.8rem', fontWeight: '700', color: item.avg_score < 0 ? '#ef4444' : '#10b981' }}>
                            {item.avg_score >= 0 ? `+${parseFloat(item.avg_score).toFixed(1)}` : parseFloat(item.avg_score).toFixed(1)}
                          </td>
                          <td style={{ padding: '0.8rem' }}>
                            <span className={`badge ${item.avg_score >= 0 ? 'severity-minor' : (item.avg_score >= -10 ? 'severity-moderate' : 'severity-severe')}`}>
                              {item.avg_score >= 0 ? 'Excellent' : (item.avg_score >= -10 ? 'Fair/Satisfactory' : 'Requires Intervention')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}



      {/* ═══════════════════════════════════════════════════════════════════
           LOG INCIDENT MODAL — Redesigned with Quick-Log + Batch
         ═══════════════════════════════════════════════════════════════════ */}
      {showLogModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeLogModal(); }}>
          <div className="modal-content-card log-modal-wide">
            {/* Modal Header */}
            <div className="log-modal-header">
              <div>
                <h2>
                  {logMode === 'batch' ? '⚡ Batch Log Incidents' : '📋 Log Disciplinary Incident'}
                </h2>
                <p className="modal-subtitle">
                  {logMode === 'batch' 
                    ? 'Select multiple students and apply the same infraction to all.' 
                    : 'Report a conduct incident for a single student.'}
                </p>
              </div>
              <button className="modal-close-btn" onClick={closeLogModal}><X size={20} /></button>
            </div>

            <form onSubmit={handleCreateIncident}>
              {/* ─── Step 1: Quick Templates ──────────────────────────────── */}
              <div className="log-step">
                <div className="step-label">
                  <span className="step-number">1</span>
                  <span>Select Infraction Type</span>
                </div>
                <div className="template-grid">
                  {INFRACTION_TEMPLATES.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      className={`template-chip ${selectedTemplate?.id === t.id ? 'active' : ''} ${t.id === 'custom' ? 'custom' : ''}`}
                      onClick={() => selectTemplate(t)}
                    >
                      <span className="template-icon">{t.icon}</span>
                      <span className="template-label">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* ─── Step 2: Student Selection ────────────────────────────── */}
              <div className="log-step">
                <div className="step-label">
                  <span className="step-number">2</span>
                  <span>
                    {logMode === 'batch' ? 'Select Students (Multiple)' : 'Select Student'}
                  </span>
                </div>

                <div className="student-search-area">
                  <div className="search-input-wrapper">
                    <Search size={16} />
                    <input 
                      type="text" 
                      placeholder="Type student name or admission number..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      autoComplete="off"
                    />
                  </div>

                  {/* Dropdown Results */}
                  {students.length > 0 && (
                    <div className="student-search-results">
                      {students.map(s => (
                        <div 
                          key={s.id} 
                          className="student-search-row"
                          onClick={() => addStudent(s)}
                        >
                          <div className="student-row-main">
                            <UserCheck size={16} />
                            <span className="student-row-name">{s.user_first_name} {s.user_last_name}</span>
                          </div>
                          <div className="student-row-meta">
                            <span><Hash size={12} /> {s.admission_number || 'N/A'}</span>
                            <span><BookOpen size={12} /> {s.form_name || '—'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Selected Student Cards */}
                {selectedStudents.length > 0 && (
                  <div className="selected-students-strip">
                    {selectedStudents.map(s => (
                      <div key={s.id} className="selected-student-card">
                        <div className="selected-student-info">
                          <span className="selected-student-name">{s.user_first_name} {s.user_last_name}</span>
                          <span className="selected-student-meta">{s.admission_number || 'N/A'} • {s.form_name || '—'}</span>
                        </div>
                        <button type="button" className="remove-student-btn" onClick={() => removeStudent(s.id)}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    {logMode === 'batch' && (
                      <div className="batch-count-badge">
                        {selectedStudents.length} student{selectedStudents.length !== 1 ? 's' : ''} selected
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ─── Step 3: Incident Details ─────────────────────────────── */}
              {selectedTemplate && (
                <div className="log-step">
                  <div className="step-label">
                    <span className="step-number">3</span>
                    <span>Incident Details</span>
                  </div>

                  {/* Title (editable, pre-filled from template) */}
                  <div className="form-group">
                    <label>Incident Title</label>
                    <input 
                      type="text" 
                      required
                      value={newIncident.title}
                      onChange={(e) => setNewIncident({...newIncident, title: e.target.value})}
                      placeholder="e.g. Skipping class / Assemblies lateness"
                    />
                  </div>

                  {/* Description (editable, pre-filled from template) */}
                  {selectedTemplate.id === 'custom' && (
                    <div className="form-group">
                      <label>Incident Details / Narrative</label>
                      <textarea 
                        required
                        value={newIncident.description}
                        onChange={(e) => setNewIncident({...newIncident, description: e.target.value})}
                        placeholder="Write a clear account of the offense..."
                        rows={3}
                      />
                    </div>
                  )}

                  <div className="form-row-3col">
                    {/* Severity */}
                    <div className="form-group">
                      <label>Severity</label>
                      <select 
                        value={newIncident.severity}
                        onChange={(e) => setNewIncident({...newIncident, severity: e.target.value})}
                      >
                        <option value="MINOR">Minor</option>
                        <option value="MODERATE">Moderate</option>
                        <option value="MAJOR">Major</option>
                        <option value="SEVERE">Severe</option>
                      </select>
                    </div>

                    {/* Location (Smart Picker) */}
                    <div className="form-group">
                      <label><MapPin size={13} /> Location</label>
                      <select 
                        value={newIncident.location}
                        onChange={(e) => setNewIncident({...newIncident, location: e.target.value})}
                      >
                        <option value="">Select location</option>
                        {SCHOOL_LOCATIONS.map(loc => (
                          <option key={loc} value={loc}>{loc}</option>
                        ))}
                      </select>
                    </div>

                    {/* Date with quick buttons */}
                    <div className="form-group">
                      <label><Calendar size={13} /> Date</label>
                      <input 
                        type="date"
                        value={newIncident.incident_date}
                        onChange={(e) => setNewIncident({...newIncident, incident_date: e.target.value})}
                      />
                      <div className="quick-date-btns">
                        <button type="button" onClick={setDateToday} className="quick-date-btn">Today</button>
                        <button type="button" onClick={setDateYesterday} className="quick-date-btn">Yesterday</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── Actions ──────────────────────────────────────────────── */}
              <div className="modal-actions-row">
                <PremiumButton type="button" variant="secondary" onClick={closeLogModal}>
                  Cancel
                </PremiumButton>
                <PremiumButton 
                  type="submit" 
                  variant="primary" 
                  disabled={submitting || selectedStudents.length === 0 || !selectedTemplate}
                >
                  {submitting 
                    ? 'Logging...' 
                    : logMode === 'batch' 
                      ? `Log ${selectedStudents.length} Incident${selectedStudents.length !== 1 ? 's' : ''}`
                      : 'Submit Incident'
                  }
                </PremiumButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
           RESOLVE INCIDENT MODAL
         ═══════════════════════════════════════════════════════════════════ */}
      {showResolveModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowResolveModal(false); }}>
          <div className="modal-content-card">
            <div className="log-modal-header">
              <div>
                <h2>⚖️ Resolve Incident</h2>
                <p className="modal-subtitle">{activeIncident?.title}</p>
              </div>
              <button className="modal-close-btn" onClick={() => setShowResolveModal(false)}><X size={20} /></button>
            </div>

            {/* Incident Context Card */}
            <div className="resolve-context-card">
              <div className="context-row">
                <span className="context-label">Student</span>
                <span className="context-value">{activeIncident?.student_name} ({activeIncident?.admission_number})</span>
              </div>
              <div className="context-row">
                <span className="context-label">Class</span>
                <span className="context-value">{activeIncident?.form_name}</span>
              </div>
              <div className="context-row">
                <span className="context-label">Severity</span>
                <span className={`badge severity-${activeIncident?.severity?.toLowerCase()}`}>{activeIncident?.severity_display}</span>
              </div>
            </div>

            <form onSubmit={handleResolveIncident}>
              <div className="form-group">
                <label>Demerit Points (subtracted from conduct score)</label>
                <input 
                  type="number" 
                  min="0"
                  value={resolveForm.demerits}
                  onChange={(e) => setResolveForm({...resolveForm, demerits: parseInt(e.target.value) || 0})}
                  placeholder="e.g. 5 demerits"
                />
                {activeIncident && (
                  <small className="help-text text-gold" style={{ display: 'block', marginTop: '0.25rem', color: 'var(--genesis-gold)' }}>
                    💡 Suggested range for {activeIncident.infraction_type}: 
                    {activeIncident.infraction_type === 'LATENESS' && ' 1-3 pts'}
                    {activeIncident.infraction_type === 'UNIFORM' && ' 1-3 pts'}
                    {activeIncident.infraction_type === 'PHONE_USE' && ' 4-8 pts'}
                    {activeIncident.infraction_type === 'DISRUPTION' && ' 4-8 pts'}
                    {activeIncident.infraction_type === 'TRUANCY' && ' 9-15 pts'}
                    {activeIncident.infraction_type === 'FIGHTING' && ' 16-30 pts'}
                    {activeIncident.infraction_type === 'THEFT' && ' 16-30 pts'}
                    {activeIncident.infraction_type === 'ASSAULT' && ' 31-100 pts'}
                    {activeIncident.infraction_type === 'CUSTOM' && ' Any (0-100) pts'}
                  </small>
                )}
              </div>

              <div className="form-group">
                <label>Surcharge / Damage Fine (GHS)</label>
                <input 
                  type="number" 
                  step="0.01"
                  min="0"
                  value={resolveForm.surcharge}
                  onChange={(e) => setResolveForm({...resolveForm, surcharge: parseFloat(e.target.value) || 0.0})}
                  placeholder="e.g. 100.00"
                />
                <small className="help-text">Will flag as 'Pending Invoice' for accountant ledger creation.</small>
              </div>

              <div className="form-group">
                <label>Assigned Sanction / Action</label>
                <select 
                  value={resolveForm.sanction}
                  onChange={(e) => setResolveForm({...resolveForm, sanction: e.target.value})}
                >
                  <option value="NONE">None</option>
                  <option value="WARNING">Warning</option>
                  <option value="DETENTION">Detention (Automatic at -10 cumulative pts)</option>
                  <option value="MANUAL_LABOR">Manual Labor</option>
                  <option value="INTERNAL_SUSPENSION">Internal Suspension (Automatic at -25 cumulative pts)</option>
                  <option value="EXTERNAL_SUSPENSION">External Suspension</option>
                  <option value="COMMITTEE_REVIEW">Committee Review (Automatic at -40 cumulative pts)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Override Justification Note</label>
                <textarea 
                  rows={2}
                  value={resolveForm.override_justification}
                  onChange={(e) => setResolveForm({...resolveForm, override_justification: e.target.value})}
                  placeholder="Required if assigning points outside suggested range or overriding progressive sanctions."
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                />
              </div>

              <div className="form-group checkbox-group">
                <input 
                  type="checkbox" 
                  id="is_served"
                  checked={resolveForm.is_served}
                  onChange={(e) => setResolveForm({...resolveForm, is_served: e.target.checked})}
                />
                <label htmlFor="is_served">Mark Punishment as Served / Completed</label>
              </div>

              <div className="modal-actions-row">
                <PremiumButton type="button" variant="secondary" onClick={() => setShowResolveModal(false)}>
                  Cancel
                </PremiumButton>
                <PremiumButton type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Resolving...' : 'Confirm Resolution'}
                </PremiumButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
           RESOLVE APPEAL TASK MODAL
         ═══════════════════════════════════════════════════════════════════ */}
      {showResolveAppealModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowResolveAppealModal(false); }}>
          <div className="modal-content-card" style={{ maxWidth: '500px' }}>
            <div className="log-modal-header">
              <h2>⚖️ Review Disciplinary Appeal</h2>
              <button className="modal-close-btn" onClick={() => setShowResolveAppealModal(false)}><X size={20} /></button>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.02)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem', border: '1px solid rgba(255,255,255,0.04)' }}>
              <p style={{ margin: '0 0 0.5rem 0' }}><strong>Student:</strong> {activeAppeal?.student_name}</p>
              <p style={{ margin: '0 0 0.5rem 0' }}><strong>Incident:</strong> {activeAppeal?.incident_title}</p>
              <p style={{ margin: 0 }}><strong>Contest Reason:</strong> <em>"{activeAppeal?.appeal_reason}"</em></p>
            </div>
            <form onSubmit={handleResolveAppeal}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label>Appeal Resolution Decision</label>
                <select 
                  value={appealResolveForm.status}
                  onChange={(e) => setAppealResolveForm({...appealResolveForm, status: e.target.value})}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                >
                  <option value="APPROVED">Approve (Dismiss Incident & Zero Points)</option>
                  <option value="REJECTED">Reject Appeal (Uphold Demerits)</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label>Committee Remarks / Minutes *</label>
                <textarea 
                  rows={3}
                  required
                  placeholder="Provide details on the committee's findings or final decisions..."
                  value={appealResolveForm.committee_remarks}
                  onChange={(e) => setAppealResolveForm({...appealResolveForm, committee_remarks: e.target.value})}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                />
              </div>
              <div className="modal-actions-row">
                <button type="button" className="btn-glass" onClick={() => setShowResolveAppealModal(false)}>Cancel</button>
                <button type="submit" className="btn-appeal" disabled={submitting} style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '6px', cursor: 'pointer' }}>
                  {submitting ? 'Resolving...' : 'Confirm Resolution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
           LOG MERIT POINTS MODAL
         ═══════════════════════════════════════════════════════════════════ */}
      {showLogMeritModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowLogMeritModal(false); }}>
          <div className="modal-content-card" style={{ maxWidth: '500px' }}>
            <div className="log-modal-header">
              <h2>🌟 Log Student Merit</h2>
              <button className="modal-close-btn" onClick={() => setShowLogMeritModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleLogMeritSubmit}>
              {/* Select Student */}
              <div className="form-group" style={{ marginBottom: '1.2rem' }}>
                <label>Select Student *</label>
                {meritForm.student ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: '0.6rem 1rem', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div>
                      <strong>{meritForm.student.user_first_name} {meritForm.student.user_last_name}</strong>
                      <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', marginLeft: '0.5rem' }}>({meritForm.student.admission_number})</span>
                    </div>
                    <button type="button" onClick={() => setMeritForm({...meritForm, student: null})} style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: '0.8rem' }}>Remove</button>
                  </div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <input 
                      type="text" 
                      placeholder="Type name or admission number to search..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem 1rem', borderRadius: '6px' }}
                      autoComplete="off"
                    />
                    {students.length > 0 && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', maxHeight: '200px', overflowY: 'auto', marginTop: '0.25rem' }}>
                        {students.map(s => (
                          <div 
                            key={s.id} 
                            onClick={() => { setMeritForm({...meritForm, student: s}); setStudentSearch(''); setStudents([]); }}
                            style={{ padding: '0.6rem 1rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.85rem' }}
                            onMouseEnter={(e) => e.target.style.background = 'rgba(255,255,255,0.05)'}
                            onMouseLeave={(e) => e.target.style.background = 'transparent'}
                          >
                            {s.user_first_name} {s.user_last_name} ({s.admission_number})
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Behavior category */}
              <div className="form-group" style={{ marginBottom: '1.2rem' }}>
                <label>Behavior Category *</label>
                <select 
                  value={meritForm.category || 'Good Conduct'}
                  onChange={(e) => setMeritForm({...meritForm, category: e.target.value})}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                >
                  <option value="Leadership">Leadership Contribution</option>
                  <option value="Academic Excellence">Academic Excellence</option>
                  <option value="Community Service">Community Service</option>
                  <option value="Helping Peers">Helping Peers / Mentorship</option>
                  <option value="General Conduct">General Good Conduct</option>
                </select>
              </div>

              {/* Specific details */}
              <div className="form-group" style={{ marginBottom: '1.2rem' }}>
                <label>Specific Behavior Details / Reason *</label>
                <input 
                  type="text" 
                  placeholder="e.g., Led the campus cleanliness drive"
                  value={meritForm.reason}
                  onChange={(e) => setMeritForm({...meritForm, reason: e.target.value})}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                  required
                />
              </div>

              {/* Merit points */}
              <div className="form-group" style={{ marginBottom: '1.2rem' }}>
                <label>Merit Points Awarded (+1 to +10) *</label>
                <input 
                  type="number" 
                  min="1" 
                  max="10" 
                  value={meritForm.points}
                  onChange={(e) => setMeritForm({...meritForm, points: parseInt(e.target.value) || 1})}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.6rem', borderRadius: '6px' }}
                  required
                />
              </div>

              <div className="modal-actions-row">
                <button type="button" className="btn-glass" onClick={() => setShowLogMeritModal(false)}>Cancel</button>
                <button type="submit" className="btn-appeal" disabled={submitting || !meritForm.student} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '6px', cursor: 'pointer' }}>
                  {submitting ? 'Logging...' : 'Award Merits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Conduct Points Documentation Guide ─────────────────────── */}
      <ConductPointsGuide isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}
