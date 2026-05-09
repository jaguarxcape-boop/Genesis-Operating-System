import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  BookOpen, Map, GraduationCap, Building2, Layers, Plus, Calendar, Hash, User, Info, 
  Settings, Search, Filter, TrendingUp, Zap, Briefcase, Users, UserCheck, ShieldCheck, Check, Menu, X
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import { 
  getYears, getTerms, getDepartments, getForms, getSubjects, 
  createYear, createTerm, createDepartment, createForm, createSubject,
  updateYear, updateTerm, updateDepartment, updateForm, updateSubject,
  generateCalendarDays
} from '../../api/admin/academics';
import { getCalendarDays, updateCalendarDay } from '../../api/admin/attendance';
import { apiGet } from '../../api/auth/client';
import { getEnrollments, getSubjectAssignments, getStaff } from '../../api/admin/people';
import useTenantStore from '../../store/tenantStore';
import useAcademicStore from '../../store/academicStore';
import InstitutionalFocusBar from '../../components/Admin/InstitutionalFocusBar';
import AuditBlockerModal from '../../components/Admin/AuditBlockerModal';
import './AcademicsManager.css';

import { useAuthStore } from '../../store/authStore';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';

// Helper: format ISO date strings to human-readable form
function formatDate(isoDate, opts = {}) {
  if (!isoDate) return null;
  try {
    // Some responses may already be Date objects
    const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    if (Number.isNaN(d.getTime())) return isoDate;
    const { weekday = false, locale = undefined } = opts;
    const baseOpts = { year: 'numeric', month: 'short', day: 'numeric' };
    const fmtOpts = weekday ? { weekday: 'short', ...baseOpts } : baseOpts;
    return d.toLocaleDateString(locale, fmtOpts);
  } catch (err) {
    return isoDate;
  }
}

function isTermClosed(term) {
  return Boolean(term?.is_locked || term?.ended_at);
}

function getTermStatusLabel(term) {
  if (term?.is_active) return 'ACTIVE';
  if (term?.is_locked) return 'LOCKED';
  if (term?.ended_at) return 'CLOSED';
  return 'INACTIVE';
}

export default function AcademicsManager() {
  const { isAuthenticated, roadmap, bootstrapAuth } = useAuthStore();
  const { schoolId } = useTenantStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'years');
  const { notify, confirm } = usePremiumNotification();
  const [data, setData] = useState({ 
    years: [], terms: [], depts: [], forms: [], subjects: [],
    enrollments: [], assignments: [], staff: [] 
  });
  const { focusYearId, focusTermId, hydrateFocus } = useAcademicStore();
  const hasActiveYear = data.years.some(y => y.is_active);
  const [modalOpen, setModalOpen] = useState(null); // 'year', 'term', 'dept', 'form', 'subject'
  const [editingItem, setEditingItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditBlockers, setAuditBlockers] = useState(null);
  const [auditType, setAuditType] = useState('Year');
  const [selectedYearId, setSelectedYearId] = useState(null);
  const [selectedTermId, setSelectedTermId] = useState(null);
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [selectedFormId, setSelectedFormId] = useState(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deactivationModalOpen, setDeactivationModalOpen] = useState(false);
  const [deactivationTerm, setDeactivationTerm] = useState(null);
  const [deactivationConfirmText, setDeactivationConfirmText] = useState('');
  const [deactivationError, setDeactivationError] = useState(null);
  const [deactivationSubmitting, setDeactivationSubmitting] = useState(false);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarDays, setCalendarDays] = useState([]);
  const [calendarChanges, setCalendarChanges] = useState({});
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [bulkStatus, setBulkStatus] = useState('HOLIDAY');

  const toggleSidebar = () => setSidebarOpen(v => !v);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [y, t, d, f, s, e, a, staff] = await Promise.all([
        getYears(), getTerms(), getDepartments(), getForms(), getSubjects(),
        getEnrollments(), getSubjectAssignments(), getStaff()
      ]);
      setData({ 
        years: y?.results || (Array.isArray(y) ? y : []), 
        terms: t?.results || (Array.isArray(t) ? t : []), 
        depts: d?.results || (Array.isArray(d) ? d : []), 
        forms: f?.results || (Array.isArray(f) ? f : []),
        subjects: s?.results || (Array.isArray(s) ? s : []),
        enrollments: e?.results || (Array.isArray(e) ? e : []),
        assignments: a?.results || (Array.isArray(a) ? a : []),
        staff: staff?.results || (Array.isArray(staff) ? staff : [])
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  useEffect(() => {
    if (schoolId || isAuthenticated) {
      hydrateFocus();
      fetchAll();
    }
  }, [schoolId, isAuthenticated, focusYearId, focusTermId]);

  const handleSubmit = async (e, type) => {
    if (submitting) return;
    e.preventDefault();
    
    setSubmitting(true);
    setError(null);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    
    // Handle checkbox: only include when present in the form
    if (formData.has('is_active')) {
      payload.is_active = !!formData.get('is_active');
    } else {
      // if editing, avoid overwriting is_active when the form doesn't include it
      if (!editingItem) {
        payload.is_active = false;
      }
    }

    // Sanitize empty strings to null for foreign keys
    ['head_of_department', 'department', 'next_form', 'year', 'starts_on', 'ends_on', 'ended_at', 'starts_at'].forEach(field => {
      if (payload[field] === '') {
        payload[field] = null;
      }
    });

    // Client-side validation for terms
    if (type === 'term') {
      try {
        const s = payload.starts_on ? new Date(payload.starts_on) : null;
        const e = payload.ends_on ? new Date(payload.ends_on) : null;
        const ended = payload.ended_at ? new Date(payload.ended_at) : null;

        if (s && e && s.getTime() >= e.getTime()) {
          setError('Start Date must be strictly before End Date.');
          setSubmitting(false);
          return;
        }

        if (ended && s && ended.getTime() < s.getTime()) {
          setError('Ended At cannot be before the Start Date.');
          setSubmitting(false);
          return;
        }

        if (ended && e && ended.getTime() < e.getTime()) {
          setError('Ended At cannot be before the End Date.');
          setSubmitting(false);
          return;
        }

        // Ensure term dates fall within the selected academic year bounds (if available)
        const yearId = payload.year || editingItem?.year || selectedYearId;
        if (yearId) {
          const yearObj = data.years.find(y => String(y.id) === String(yearId));
          if (yearObj) {
            if (s && yearObj.starts_at) {
              const yStarts = new Date(yearObj.starts_at);
              if (s.getTime() < yStarts.getTime()) {
                setError(`Term start cannot be before the academic year starts (${yearObj.starts_at}).`);
                setSubmitting(false);
                return;
              }
            }
            if (e && yearObj.ended_at) {
              const yEnds = new Date(yearObj.ended_at);
              if (e.getTime() > yEnds.getTime()) {
                setError(`Term end cannot be after the academic year ends (${yearObj.ended_at}).`);
                setSubmitting(false);
                return;
              }
            }
          }
        }
      } catch (err) {
        // If date parsing fails, allow backend to validate but surface a generic message
        console.warn('Date validation skipped due to parse error', err);
      }
    }

    try {
      // Lifecycle triggers moved to End Cycle dashboard
      if (editingItem) {
        // UPDATE MODE (PATCH)
        if (type === 'year') await updateYear(editingItem.id, payload);
        if (type === 'term') await updateTerm(editingItem.id, payload);
        if (type === 'dept') await updateDepartment(editingItem.id, payload);
        if (type === 'form') await updateForm(editingItem.id, payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.elements.forms.selectedOptions).map(opt => opt.value);
          await updateSubject(editingItem.id, payload);
        }
      } else {
        // CREATE MODE (POST)
        if (type === 'year') await createYear(payload);
        if (type === 'term') await createTerm(payload);
        if (type === 'dept') await createDepartment(payload);
        if (type === 'form') await createForm(payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.elements.forms.selectedOptions).map(opt => opt.value);
          await createSubject(payload);
        }
      }
      
      setModalOpen(null);
      setEditingItem(null);
      await fetchAll();
      // Automatic Governance Re-sync
      if (bootstrapAuth) await bootstrapAuth();
    } catch (err) {
      setError(err.message || `Failed to ${editingItem ? 'update' : 'create'} ${type}`);
      console.error(`Error in ${type} operation:`, err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateCalendar = async (termId) => {
    // Ensure term has start and end dates before generating days
    const term = data.terms.find(t => t.id === termId);
    if (!term) {
      notify('Term not found.', 'error');
      return;
    }

    if (!term.starts_on || !term.ends_on) {
      const isConfirmed = await confirm(
        "Missing Dates",
        "This term does not have start and/or end dates set. Set them now?",
        { confirmText: 'Open Editor' }
      );
      if (isConfirmed) {
        handleEdit(term, 'term');
      }
      return;
    }

    const isConfirmed = await confirm(
      "Generate Calendar",
      "Generate operational calendar days for this term? (Weekends will be skipped)",
      { confirmText: 'Generate Days' }
    );
    if (!isConfirmed) return;

    setSubmitting(true);
    try {
      const res = await generateCalendarDays(termId);
      notify(res.detail || "Calendar days generated successfully.", 'success');
      fetchAll();
    } catch (err) {
      setError(err.message || "Failed to generate calendar days.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item, type) => {
    setEditingItem(item);
    setModalOpen(type);
  };

  const openAddModal = (type) => {
    setEditingItem(null);
    setModalOpen(type);
  }

  // handleToggleActive moved to EndCycleDashboard

  // handleConfirmDeactivation moved to EndCycleDashboard

  const openCalendarModal = async (termId) => {
    setCalendarModalOpen(true);
    setCalendarLoading(true);
    try {
      console.debug('Opening calendar modal for termId=', termId);
      const res = await getCalendarDays(termId);
      // Normalize possible response shapes and ensure we only show days for this term
      let items = [];
      if (!res) items = [];
      else if (Array.isArray(res)) items = res;
      else if (res.results && Array.isArray(res.results)) items = res.results;
      else if (res.data && Array.isArray(res.data)) items = res.data;
      else {
        // Fallback: try to collect any arrays in the response object
        items = Object.values(res).find(v => Array.isArray(v)) || [];
      }

      const normalized = (items || []).filter(d => {
        // d.term may be numeric id, string id, or nested object with id
        if (!d) return false;
        if (d.term === undefined || d.term === null) return false;
        if (typeof d.term === 'number') return Number(d.term) === Number(termId);
        if (typeof d.term === 'string') return d.term === String(termId) || d.term === `${termId}`;
        if (typeof d.term === 'object' && d.term.id !== undefined) return Number(d.term.id) === Number(termId);
        return false;
      });

      // If server already filtered by term, normalized may equal items; otherwise, if normalized is empty but items contains days that include a `term` field missing, fall back to using items directly.
      const days = normalized.length > 0 ? normalized : items;
      setCalendarDays(days);

      // Diagnostic: if no days found, attempt to fetch all calendar days for this tenant
      if ((!days || days.length === 0)) {
        try {
          const all = await apiGet('/attendance/calendar/');
          console.debug('Fallback fetch all calendar days result:', all);
          // If we find days in the tenant, surface a developer hint
          const allItems = all?.results || (Array.isArray(all) ? all : []);
          if (allItems.length > 0) {
            console.warn('Found calendar days for tenant but none matched term filter. Check term id mapping.');
            // keep showing empty list but inform user
            notify('No calendar days found for this term. However, the tenant has calendar days. Check term assignment or open the console for diagnostics.', 'warning');
          }
        } catch (err) {
          console.debug('Fallback fetch all calendar days failed', err);
        }
      }
      setCalendarChanges({});
    } catch (err) {
      console.error('Failed to load calendar days', err);
      notify(err.message || 'Failed to load calendar days', 'error');
    } finally {
      setCalendarLoading(false);
    }
  };

  const closeCalendarModal = () => {
    setCalendarModalOpen(false);
    setCalendarDays([]);
    setCalendarChanges({});
  };

  const handleCalendarFieldChange = (dayId, field, value) => {
    setCalendarDays(prev => prev.map(d => d.id === dayId ? { ...d, [field]: value } : d));
    setCalendarChanges(prev => ({ ...prev, [dayId]: { ...(prev[dayId] || {}), [field]: value } }));
  };

  const applyRangeToDays = () => {
    if (!rangeFrom || !rangeTo) {
      notify('Select both From and To dates for the range.', 'warning');
      return;
    }
    const fromTs = new Date(rangeFrom).setHours(0,0,0,0);
    const toTs = new Date(rangeTo).setHours(23,59,59,999);
    if (isNaN(fromTs) || isNaN(toTs) || fromTs > toTs) {
      notify('Invalid date range: Start cannot be after End.', 'warning');
      return;
    }

    let updated = 0;
    calendarDays.forEach(d => {
      const dayTs = new Date(d.date).setHours(12,0,0,0);
      if (!isNaN(dayTs) && dayTs >= fromTs && dayTs <= toTs) {
        // If marking holiday/closed and label empty, provide a default label
        if ((bulkStatus === 'HOLIDAY' || bulkStatus === 'CLOSED') && (!d.label || d.label.trim() === '')) {
          handleCalendarFieldChange(d.id, 'label', bulkStatus === 'HOLIDAY' ? 'Holiday' : 'Closed');
        }
        handleCalendarFieldChange(d.id, 'day_status', bulkStatus);
        updated += 1;
      }
    });

    if (updated === 0) notify('No calendar days matched the selected range.', 'info');
    else notify(`Applied ${bulkStatus} to ${updated} day(s). Save to persist.`, 'success');
  };

  const saveCalendarChanges = async () => {
    const entries = Object.entries(calendarChanges);
    if (entries.length === 0) {
      closeCalendarModal();
      return;
    }
    try {
      setCalendarLoading(true);
      for (const [dayId, payload] of entries) {
        await updateCalendarDay(dayId, payload);
      }
      notify('Calendar updates saved.', 'success');
      // refresh data
      closeCalendarModal();
      fetchAll();
    } catch (err) {
      console.error('Failed to save calendar changes', err);
      notify(err.message || 'Failed to save calendar changes', 'error');
    } finally {
      setCalendarLoading(false);
    }
  };

  return (
    <div className="admin-container admin-section academics-manager-container">


      <InstitutionalFocusBar />

      <GlassCard hover={false} className="admin-glass-reduced academics-layout-canvas" style={{ minHeight: '750px', padding: '0' }}>
        <aside className={`academics-sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-brand">
             <ShieldCheck size={20} className="u-text-cyan-400" />
             <span>GOVERNANCE</span>
          </div>

          <nav className="sidebar-nav-group">
            <button 
              className={`sidebar-nav-item ${activeTab === 'years' ? 'active' : ''}`}
              onClick={() => { setActiveTab('years'); setSelectedYearId(null); setSelectedTermId(null); }}
            >
              <Map size={18}/>
              <span>Sessions</span>
            </button>

            <button 
              className={`sidebar-nav-item ${activeTab === 'depts' ? 'active' : ''}`}
              onClick={() => { setActiveTab('depts'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
            >
              <Building2 size={18}/>
              <span>Departments</span>
            </button>

            <button 
              className={`sidebar-nav-item ${activeTab === 'forms' ? 'active' : ''}`}
              onClick={() => { setActiveTab('forms'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
            >
              <Layers size={18}/>
              <span>Forms & Classes</span>
            </button>
            
            <button 
              className={`sidebar-nav-item ${activeTab === 'subjects' ? 'active' : ''}`}
              onClick={() => { setActiveTab('subjects'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
            >
              <GraduationCap size={18}/>
              <span>Curriculum</span>
            </button>
          </nav>

          <div className="sidebar-footer-info">
             <div className="footer-status">
                <div className="status-dot active" />
                <span>Synchronized</span>
             </div>
          </div>
        </aside>

        <main className="academics-content-area">
          <header className="content-header-minimal">
             <div className="header-breadcrumbs">
                <span className="breadcrumb-root">Academics</span>
                <span className="breadcrumb-divider">/</span>
                <span className="breadcrumb-active u-capitalize">{activeTab}</span>
             </div>

             <div className="header-actions-group">
               <button className="sidebar-toggle-btn" onClick={toggleSidebar} aria-label="Toggle sidebar">
                 {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
               </button>
                {activeTab === 'years' && !selectedYearId && !selectedTermId && (
                  <PremiumButton
                    onClick={() => !hasActiveYear && openAddModal('year')}
                    size="sm"
                    variant="primary"
                    disabled={hasActiveYear}
                    title={hasActiveYear ? 'Cannot add a new session while an academic year is active' : ''}
                  >
                    <Plus size={16}/> Add Year
                  </PremiumButton>
                )}
                {activeTab === 'depts' && !selectedDeptId && <PremiumButton onClick={() => openAddModal('dept')} size="sm" variant="primary"><Plus size={16}/> New Dept</PremiumButton>}
                {activeTab === 'subjects' && !selectedSubjectId && <PremiumButton onClick={() => openAddModal('subject')} size="sm" variant="primary"><Plus size={16}/> New Subject</PremiumButton>}
                {activeTab === 'forms' && !selectedFormId && <PremiumButton onClick={() => openAddModal('form')} size="sm" variant="primary"><Plus size={16}/> Register Form</PremiumButton>}
             </div>
          </header>

            {loading ? (
              <div className="admin-skeleton admin-full-skeleton u-flex-center u-text-text-muted">
                Synchronizing Governance Data...
              </div>
            ) : (
              <div className="tab-content-transition">
                {activeTab === 'years' && !selectedYearId && (
                  data.years.length > 0 ? (
                    <div className="academics-card-grid">
                      {data.years.map(y => (
                        <div key={y.id} className="academics-entity-card clickable-card" onClick={() => setSelectedYearId(y.id)} style={{ cursor: 'pointer' }}>
                          <div className="entity-card-header">
                             <div className="entity-info-group">
                                <h4 className="admin-text-large">{y.year}</h4>
                                  <div className="entity-meta-row">
                                    <Calendar className="icon-sm" />
                                    <span>Commences: {formatDate(y.starts_at) || y.starts_at}</span>
                                  </div>
                             </div>
                             <span className={`academic-status-badge ${y.is_active ? 'active' : ''}`}>
                               {y.is_active ? 'ACTIVE' : (y.year_status || 'INACTIVE')}
                             </span>
                          </div>
                          {y.year_status !== 'ARCHIVED' && (
                            <div className="u-flex-row u-gap-2 u-mt-4">
                              <PremiumButton 
                                variant="glass" 
                                size="sm" 
                                onClick={(e) => { e.stopPropagation(); handleEdit(y, 'year'); }}
                                style={{ width: 'fit-content' }}
                              >
                                <Settings className="icon-xs u-mr-1" /> Modify
                              </PremiumButton>
                            </div>
                          )}
                          <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                              <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                                  {data.terms.filter(t => t.year === y.id).length} Terms
                              </span>
                              <span className="u-text-tiny u-uppercase u-text-text-muted">Click to view terms &rarr;</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state-academics">
                      <p>No academic sessions identified in the governance ledger.</p>
                    </div>
                  )
                )}

                {activeTab === 'years' && selectedYearId && (
                  (() => {
                    const yearData = data.years.find(y => y.id === selectedYearId);
                    if (!yearData) return null;
                    const yearTerms = data.terms.filter(t => t.year === selectedYearId);
                    const isArchived = yearData.year_status === 'ARCHIVED';
                    const hasActiveTerm = yearTerms.some(t => t.is_active);

                    return (
                      <div className="u-flex-col u-w-full">
                        {!selectedTermId ? (
                          <>
                            <div className="u-flex-center-between u-mb-4">
                               <PremiumButton variant="glass" size="sm" onClick={() => setSelectedYearId(null)}>
                                 &larr; Back to Sessions
                               </PremiumButton>
                               <PremiumButton
                                 onClick={() => { if (!isArchived && !hasActiveTerm) openAddModal('term'); }}
                                 size="sm"
                                 variant="primary"
                                 disabled={isArchived || hasActiveTerm}
                                 title={isArchived ? 'Cannot add term to an archived session' : (hasActiveTerm ? 'Cannot add a term while an active term exists' : '')}
                               >
                                 <Plus className="icon-sm icon-margin"/> Add Term
                               </PremiumButton>
                            </div>

                            <div className="subjects-stats-banner u-mb-6">
                               <div className="stat-item">
                                  <Map className="icon-sm" />
                                  <span>Session: <span className="stat-value">{yearData.year}</span></span>
                               </div>
                               <div className="stat-item">
                                 <Calendar className="icon-sm" />
                                 <span>Commences: <span className="stat-value">{formatDate(yearData.starts_at) || yearData.starts_at}</span></span>
                               </div>
                               <div className="stat-item">
                                  <span className={`academic-status-badge ${yearData.is_active ? 'active' : ''}`}>
                                    {yearData.is_active ? 'ACTIVE' : (yearData.year_status || 'INACTIVE')}
                                  </span>
                               </div>
                            </div>

                            <h3 className="admin-subtitle u-mb-4">Terms within {yearData.year}</h3>

                            {yearTerms.length > 0 ? (
                              <div className="academics-card-grid">
                                {yearTerms.map(t => (
                                  <div key={t.id} className="academics-entity-card clickable-card" onClick={() => setSelectedTermId(t.id)} style={{ cursor: 'pointer' }}>
                                    <div className="entity-card-header">
                                       <div className="entity-info-group">
                                          <h4 className="admin-text-large">{t.term_display || t.term}</h4>
                                        <div className="entity-meta-row">
                                          <Calendar className="icon-sm" />
                                          <span>Starts: <span className="u-text-white">{formatDate(t.starts_on) || 'Not Scheduled'}</span></span>
                                        </div>
                                        <div className="entity-meta-row">
                                          <Calendar className="icon-sm" />
                                          <span>Ends: <span className="u-text-white">{formatDate(t.ends_on) || 'Not Scheduled'}</span></span>
                                        </div>
                                       </div>
                                         <div className="u-flex-row u-gap-2 term-badges">
                                            {t.id === focusTermId && <span className="subject-type-badge core">FOCUS</span>}
                                            <span className={`academic-status-badge ${t.is_active ? 'active' : ''}`}>
                                              {getTermStatusLabel(t)}
                                            </span>
                                            {t.is_active && (
                                              <span className="active-term-check" title="Active term">
                                                <Check size={14} />
                                              </span>
                                            )}
                                         </div>
                                    </div>
                                    {!isArchived && !isTermClosed(t) && (
                                      <div className="u-flex-row u-gap-2 u-mt-4">
                                        <PremiumButton 
                                          variant="glass" 
                                          size="sm" 
                                          onClick={(e) => { e.stopPropagation(); handleEdit(t, 'term'); }}
                                          style={{ width: 'fit-content' }}
                                          
                                        >
                                          <Settings className="icon-xs u-mr-1" /> Modify
                                        </PremiumButton>
                                      </div>
                                    )}
                                    <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                        <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                                            {data.assignments.filter(a => a.term === t.id).length} Assignments
                                        </span>
                                        <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="empty-state-academics">
                                <BookOpen className="icon-lg u-mb-4 u-opacity-20" />
                                <p>No terms initialized for this academic session.</p>
                              </div>
                            )}
                          </>
                        ) : (
                          // TERM DETAIL VIEW
                          (() => {
                             const termData = yearTerms.find(t => t.id === selectedTermId);
                             if (!termData) return null;
                             const termAssignments = data.assignments.filter(a => a.term === selectedTermId);

                             return (
                               <div className="term-detail-view fade-in">
                                  <div className="u-flex-center-between u-mb-4">
                                     <PremiumButton variant="glass" size="sm" onClick={() => setSelectedTermId(null)}>
                                       &larr; Back to {yearData.year} Terms
                                     </PremiumButton>
                                     {!isArchived && !isTermClosed(termData) && (
                                        <div className="u-flex-row u-gap-2">
                                          <PremiumButton 
                                             variant="glass" 
                                             size="sm" 
                                            onClick={() => handleGenerateCalendar(termData.id)}
                                            className="generate-calendar-btn"
                                             loading={submitting}
                                            disabled={!termData.starts_on || !termData.ends_on}
                                            title={!termData.starts_on || !termData.ends_on ? 'Set term start and end dates before generating calendar days' : 'Generate calendar days for this term'}
                                          >
                                             <Calendar className="icon-xs u-mr-2" /> Generate Calendar Days
                                          </PremiumButton>
                                          <PremiumButton 
                                            variant="glass"
                                            size="sm"
                                            onClick={() => openCalendarModal(termData.id)}
                                          >
                                            <Calendar className="icon-xs u-mr-2" /> Manage Calendar
                                          </PremiumButton>
                                          <PremiumButton 
                                            variant="glass" 
                                            size="sm" 
                                            onClick={() => handleEdit(termData, 'term')}
                                            disabled={termData.is_active}
                                            title={termData.is_active ? 'Active term cannot be edited' : ''}
                                          >
                                            <Settings className="icon-xs u-mr-2" /> Modify Term Settings
                                          </PremiumButton>
                                        </div>
                                     )}
                                  </div>

                                  <div className="term-focus-header u-mb-8">
                                     <div className="term-focus-main">
                                        <div className="term-focus-icon">
                                           <BookOpen size={24} />
                                        </div>
                                        <div className="term-focus-info">
                                           <h2 className="focus-title">{termData.term_display || termData.term}</h2>
                                           <p className="focus-subtitle">Operational Period for {yearData.year}</p>
                                        </div>
                                     </div>

                                     <div className="term-focus-stats">
                                        <div className="focus-stat-item">
                                           <span className="stat-label">Commences</span>
                                           <div className="stat-value-group">
                                              <Calendar size={14} className="u-text-cyan-400" />
                                              <span className="stat-value">{formatDate(termData.starts_on) || 'Not Scheduled'}</span>
                                           </div>
                                        </div>
                                        <div className="focus-stat-divider" />
                                        <div className="focus-stat-item">
                                           <span className="stat-label">Concludes</span>
                                           <div className="stat-value-group">
                                              <Calendar size={14} className="u-text-pink-400" />
                                              <span className="stat-value">{formatDate(termData.ends_on) || 'Not Scheduled'}</span>
                                           </div>
                                        </div>
                                        <div className="focus-stat-divider" />
                                         <div className="focus-stat-item">
                                           <span className="stat-label">Ended At</span>
                                           <div className="stat-value-group">
                                             <Calendar size={14} className="u-text-orange-400" />
                                             <span className="stat-value">{formatDate(termData.ended_at) || 'Not Closed'}</span>
                                           </div>
                                         </div>
                                         <div className="focus-stat-divider" />
                                        <div className="focus-stat-item">
                                           <span className="stat-label">System State</span>
                                           <div className={`focus-status-pill ${termData.is_active ? 'active' : ''}`}>
                                              <div className="status-dot" />
                                              <span>{getTermStatusLabel(termData)}</span>
                                           </div>
                                        </div>
                                     </div>
                                  </div>

                                  <div className="academics-card-grid">
                                     <GlassCard className="academics-entity-card">
                                        <h4 className="admin-subtitle u-mb-2">Academic Settings</h4>
                                        <div className="entity-meta-row u-mb-2">
                                           <Info className="icon-sm" />
                                           <span>Grading Schema: <span className="u-text-white">{termData.grading_criteria_detail?.name || 'Standard Schema'}</span></span>
                                        </div>
                                        <div className="entity-meta-row">
                                           <Users className="icon-sm" />
                                           <span>Max Attendance Days: <span className="u-text-white">{termData.total_attendance_possible || 0}</span></span>
                                        </div>
                                     </GlassCard>

                                     <GlassCard className="academics-entity-card">
                                        <h4 className="admin-subtitle u-mb-2">Term Deployment</h4>
                                        <div className="entity-meta-row u-mb-2">
                                           <Briefcase className="icon-sm" />
                                           <span>Active Teacher Assignments: <span className="u-text-white">{termAssignments.length}</span></span>
                                        </div>
                                        {termData.id === focusTermId && (
                                          <div className="entity-meta-row">
                                             <Zap className="icon-sm u-text-accent" />
                                             <span className="u-text-accent">This is the current operating term.</span>
                                          </div>
                                        )}
                                     </GlassCard>
                                  </div>
                               </div>
                             );
                          })()
                        )}
                      </div>
                    );
                  })()
                )}

                {activeTab === 'depts' && !selectedDeptId && (
                  <div className="u-flex-col u-w-full fade-in">
                    <div className="term-focus-header u-mb-8">
                       <div className="term-focus-main">
                          <div className="term-focus-icon">
                             <Building2 size={24} />
                          </div>
                          <div className="term-focus-info">
                             <h2 className="focus-title">Institutional Org</h2>
                             <p className="focus-subtitle">Departmental Mapping & Governance</p>
                          </div>
                       </div>

                       <div className="term-focus-stats">
                          <div className="focus-stat-item">
                             <span className="stat-label">Total Depts</span>
                             <div className="stat-value-group">
                                <span className="stat-value">{data.depts.length}</span>
                             </div>
                          </div>
                          <div className="focus-stat-divider" />
                          <div className="focus-stat-item">
                             <span className="stat-label">Operational Classes</span>
                             <div className="stat-value-group">
                                <span className="stat-value">{data.forms.length}</span>
                             </div>
                          </div>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search size={16} />
                          <input 
                            type="text" 
                            placeholder="Find department..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                    </div>

                    {data.depts.length > 0 ? (
                      <div className="academics-card-grid">
                        {data.depts
                        .filter(d => d.name.toLowerCase().includes(searchTerm.toLowerCase()))
                        .map(d => {
                          const deptForms = data.forms.filter(f => f.department === d.id).length;
                          const deptSubjects = data.subjects.filter(s => s.department === d.id).length;

                          return (
                            <div key={d.id} className="academics-entity-card clickable-card" onClick={() => setSelectedDeptId(d.id)} style={{ cursor: 'pointer' }}>
                              <div className="entity-card-header">
                                 <div className="entity-info-group">
                                    <h4 className="admin-text-large">{d.name}</h4>
                                    <div className="entity-meta-row">
                                       <User className="icon-sm" />
                                       <span>HOD: <span className="u-text-white">{d.head_of_department_name || 'Unassigned'}</span></span>
                                    </div>
                                 </div>
                                 <div className="academic-status-badge active">
                                    Core Dept
                                 </div>
                              </div>
                              <div className="card-stats-row u-mt-2">
                                 <div className="stat-pill active">
                                    <Layers className="icon-xs" />
                                    <span>{deptForms} Classes</span>
                                 </div>
                                 <div className="stat-pill active">
                                    <GraduationCap className="icon-xs" />
                                    <span>{deptSubjects} Subjects</span>
                                 </div>
                              </div>
                              <div className="u-flex-row u-gap-2 u-mt-auto u-pt-4 u-border-t-glass">
                                 <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(d, 'dept'); }}>
                                    <Settings className="icon-xs icon-margin" /> Modify
                                 </PremiumButton>
                                 <PremiumButton variant="primary" size="sm" onClick={(e) => { e.stopPropagation(); setSelectedDeptId(d.id); openAddModal('subject'); }}>
                                    <GraduationCap className="icon-xs icon-margin" /> Manage Subjects
                                 </PremiumButton>
                              </div>
                            </div>
                          );
                        })
                      }
                      </div>
                    ) : (
                      <div className="empty-state-academics">
                         <Building2 className="icon-lg u-mb-4 u-opacity-20" />
                         <p>No departments registered in the school structure.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'depts' && selectedDeptId && (
                  (() => {
                     const deptData = data.depts.find(d => d.id === selectedDeptId);
                     if (!deptData) return null;
                     const deptForms = data.forms.filter(f => f.department === selectedDeptId);
                     const deptSubjects = data.subjects.filter(s => s.department === selectedDeptId);
                     
                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedDeptId(null)}>
                                &larr; Back to Departments
                              </PremiumButton>
                              <div className="u-flex-row u-gap-2">
                                <PremiumButton onClick={() => openAddModal('form')} size="sm" variant="primary">
                                  <Plus className="icon-sm icon-margin"/> Add Class
                                </PremiumButton>
                                <PremiumButton onClick={() => openAddModal('subject')} size="sm" variant="primary">
                                  <Plus className="icon-sm icon-margin"/> Add Subject
                                </PremiumButton>
                              </div>
                           </div>

                           <div className="term-focus-header u-mb-8">
                              <div className="term-focus-main">
                                 <div className="term-focus-icon">
                                    <Building2 size={24} />
                                 </div>
                                 <div className="term-focus-info">
                                    <h2 className="focus-title">{deptData.name}</h2>
                                    <p className="focus-subtitle">Department Administration</p>
                                 </div>
                              </div>

                              <div className="term-focus-stats">
                                 <div className="focus-stat-item">
                                    <span className="stat-label">Head of Dept</span>
                                    <div className="stat-value-group">
                                       <User size={14} className="u-text-cyan-400" />
                                       <span className="stat-value">{deptData.head_of_department_name || 'Unassigned'}</span>
                                    </div>
                                 </div>
                                 <div className="focus-stat-divider" />
                                 <div className="focus-stat-item">
                                    <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(deptData, 'dept')}>
                                        <Settings size={14} className="u-mr-1" /> Settings
                                    </PremiumButton>
                                 </div>
                              </div>
                           </div>

                           {/* Render Forms */}
                           <h3 className="admin-subtitle u-mb-4">Classes in {deptData.name}</h3>
                           {deptForms.length > 0 ? (
                             <div className="academics-card-grid u-mb-6">
                               {deptForms.map(f => (
                                 <div key={f.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{f.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                         </div>
                                      </div>
                                   </div>
                                   <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                      <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(f, 'form')}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Class
                                      </PremiumButton>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics u-mb-6" style={{ minHeight: '150px' }}>
                               <Layers className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No classes registered in this department.</p>
                             </div>
                           )}

                           {/* Render Subjects */}
                           <h3 className="admin-subtitle u-mb-4 u-mt-4">Subjects in {deptData.name}</h3>
                           {deptSubjects.length > 0 ? (
                             <div className="academics-card-grid">
                               {deptSubjects.map(s => (
                                 <div key={s.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{s.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                         </div>
                                      </div>
                                      <div className="u-flex-row u-gap-2">
                                         {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                         {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                      </div>
                                   </div>
                                   <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                      <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(s, 'subject')}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Subject
                                      </PremiumButton>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics" style={{ minHeight: '150px' }}>
                               <GraduationCap className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No subjects mapped to this department.</p>
                             </div>
                           )}

                        </div>
                     );
                  })()
                )}

                {activeTab === 'subjects' && !selectedSubjectId && (
                  <div className="u-flex-col u-w-full fade-in">
                    <div className="term-focus-header u-mb-8">
                       <div className="term-focus-main">
                          <div className="term-focus-icon">
                             <GraduationCap size={24} />
                          </div>
                          <div className="term-focus-info">
                             <h2 className="focus-title">Active Curriculum</h2>
                             <p className="focus-subtitle">Subject Inventory & Deployment</p>
                          </div>
                       </div>

                       <div className="term-focus-stats">
                          <div className="focus-stat-item">
                             <span className="stat-label">Total Subjects</span>
                             <div className="stat-value-group">
                                <TrendingUp size={14} className="u-text-cyan-400" />
                                <span className="stat-value">{data.subjects.length}</span>
                             </div>
                          </div>
                          <div className="focus-stat-divider" />
                          <div className="focus-stat-item">
                             <span className="stat-label">Departments</span>
                             <div className="stat-value-group">
                                <Building2 size={14} className="u-text-pink-400" />
                                <span className="stat-value">{data.depts.length}</span>
                             </div>
                          </div>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search className="icon-sm" />
                          <input 
                            type="text" 
                            placeholder="Find subject by name or code..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                       <div className="filter-select-wrapper">
                          <Filter className="icon-sm u-text-muted" />
                          <select 
                            className="academics-filter-select"
                            value={deptFilter}
                            onChange={(e) => setDeptFilter(e.target.value)}
                          >
                             <option value="all">All Departments</option>
                             {data.depts.map(d => (
                               <option key={d.id} value={d.id}>{d.name}</option>
                             ))}
                          </select>
                       </div>
                    </div>

                    {data.subjects.length > 0 ? (
                      // Group subjects by department
                      data.depts
                        .filter(d => deptFilter === 'all' || d.id.toString() === deptFilter.toString())
                        .map(dept => {
                          const deptSubjects = data.subjects.filter(s => 
                            s.department === dept.id && 
                            (s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             s.code.toLowerCase().includes(searchTerm.toLowerCase()))
                          );
                          
                          if (deptSubjects.length === 0 && searchTerm === '' && deptFilter === 'all') return null;
                          if (deptSubjects.length === 0 && (searchTerm !== '' || deptFilter !== 'all')) return null;

                          return (
                            <div key={dept.id} className="subject-group-wrapper">
                               <div className="subject-group-header">
                                  <h3 className="subject-group-title">{dept.name}</h3>
                                  <span className="group-stats-tag">{deptSubjects.length} Items</span>
                               </div>
                               <div className="academics-card-grid">
                                  {deptSubjects.map(s => {
                                    const assignedCount = data.assignments.filter(a => 
                                      a.subject === s.id && a.term === focusTermId
                                    ).length;

                                    return (
                                      <div key={s.id} className="academics-entity-card clickable-card" onClick={() => setSelectedSubjectId(s.id)} style={{ cursor: 'pointer' }}>
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{s.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="u-flex-row u-gap-2">
                                              {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                              {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                           </div>
                                        </div>
                                        <div className="u-flex-col u-gap-2 u-mt-2">
                                           <div className="entity-meta-row">
                                              <Info className="icon-sm" />
                                              <span>Curriculum: <span className="u-text-white u-capitalize">{s.category?.toLowerCase() || 'Standard'}</span></span>
                                           </div>
                                           <div className="card-stats-row">
                                              <div className={`stat-pill ${assignedCount > 0 ? 'active' : 'warning'}`}>
                                                 <Briefcase className="icon-xs" />
                                                 <span>{assignedCount} Teachers Assigned</span>
                                              </div>
                                              <div className="stat-pill">
                                                 <Layers className="icon-xs" />
                                                 <span>{s.forms?.length || 0} Classes</span>
                                              </div>
                                           </div>
                                        </div>
                                        <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                           <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(s, 'subject'); }}>
                                              <Settings className="icon-xs u-mr-2" /> Modify Curriculum
                                           </PremiumButton>
                                           <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                               </div>
                            </div>
                          );
                        })
                    ) : (
                      <div className="empty-state-academics">
                         <GraduationCap className="icon-lg u-mb-4 u-opacity-20" />
                         <p>No subjects deployed to the active curriculum.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'subjects' && selectedSubjectId && (
                  (() => {
                     const subjectData = data.subjects.find(s => s.id === selectedSubjectId);
                     if (!subjectData) return null;
                     const subjectForms = subjectData.forms || [];
                     const subjectAssignments = data.assignments.filter(a => a.subject === selectedSubjectId && a.term === focusTermId);

                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedSubjectId(null)}>
                                &larr; Back to Subjects
                              </PremiumButton>
                              <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(subjectData, 'subject')}>
                                 <Settings className="icon-xs u-mr-2" /> Curriculum Settings
                              </PremiumButton>
                           </div>

                           <div className="term-focus-header u-mb-8">
                              <div className="term-focus-main">
                                 <div className="term-focus-icon">
                                    <GraduationCap size={24} />
                                 </div>
                                 <div className="term-focus-info">
                                    <h2 className="focus-title">{subjectData.name}</h2>
                                    <p className="focus-subtitle">Curriculum & Pedagogy</p>
                                 </div>
                              </div>

                              <div className="term-focus-stats">
                                 <div className="focus-stat-item">
                                    <span className="stat-label">Subject Code</span>
                                    <div className="stat-value-group">
                                       <Hash size={14} className="u-text-cyan-400" />
                                       <span className="stat-value u-font-mono">{subjectData.code}</span>
                                    </div>
                                 </div>
                                 <div className="focus-stat-divider" />
                                 <div className="focus-stat-item">
                                    <span className="stat-label">Department</span>
                                    <div className="stat-value-group">
                                       <Building2 size={14} className="u-text-pink-400" />
                                       <span className="stat-value">{data.depts.find(d => d.id === subjectData.department)?.name || 'Unknown'}</span>
                                    </div>
                                 </div>
                              </div>
                           </div>

                           <div className="academics-card-grid">
                              {/* Left Column: Classes */}
                              <div className="u-flex-col u-gap-4">
                                 <h3 className="admin-subtitle">Deployed Classes ({subjectForms.length})</h3>
                                 {subjectForms.length > 0 ? (
                                   subjectForms.map(f => (
                                     <GlassCard key={f.id} className="academics-entity-card">
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{f.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">Mapped</div>
                                        </div>
                                     </GlassCard>
                                   ))
                                 ) : (
                                   <div className="empty-state-academics" style={{ minHeight: '100px', padding: '1rem' }}>
                                     <p>Not deployed to any classes yet.</p>
                                   </div>
                                 )}
                              </div>

                              {/* Right Column: Teacher Assignments */}
                              <div className="u-flex-col u-gap-4">
                                 <h3 className="admin-subtitle">Active Teacher Assignments ({subjectAssignments.length})</h3>
                                 {subjectAssignments.length > 0 ? (
                                   subjectAssignments.map(a => (
                                     <GlassCard key={a.id} className="academics-entity-card">
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{a.teacher_name}</h4>
                                              <div className="entity-meta-row">
                                                 <Layers className="icon-sm" />
                                                 <span>Class: <span className="u-text-white">{data.forms.find(f => f.id === a.form)?.name || 'Unknown'}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">Teaching</div>
                                        </div>
                                     </GlassCard>
                                   ))
                                 ) : (
                                   <div className="empty-state-academics" style={{ minHeight: '100px', padding: '1rem' }}>
                                     <p>No teachers assigned to this subject for the active term.</p>
                                   </div>
                                 )}
                              </div>
                           </div>
                        </div>
                     );
                  })()
                )}


                 {activeTab === 'forms' && !selectedFormId && (
                  <div className="u-flex-col u-w-full">
                    <div className="term-focus-header u-mb-8">
                       <div className="term-focus-main">
                          <div className="term-focus-icon">
                             <Layers size={24} />
                          </div>
                          <div className="term-focus-info">
                             <h2 className="focus-title">Structural Forms</h2>
                             <p className="focus-subtitle">Class Management & Promotion Paths</p>
                          </div>
                       </div>

                       <div className="term-focus-stats">
                          <div className="focus-stat-item">
                             <span className="stat-label">Total Classes</span>
                             <div className="stat-value-group">
                                <span className="stat-value">{data.forms.length}</span>
                             </div>
                          </div>
                          <div className="focus-stat-divider" />
                          <div className="focus-stat-item">
                             <span className="stat-label">Total Enrollment</span>
                             <div className="stat-value-group">
                                <Users size={14} className="u-text-cyan-400" />
                                <span className="stat-value">{data.enrollments.length}</span>
                             </div>
                          </div>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search size={16} />
                          <input 
                            type="text" 
                            placeholder="Find class by name or code..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                       <div className="filter-select-wrapper">
                          <Filter size={16} className="u-text-muted" />
                          <select 
                            className="academics-filter-select"
                            value={deptFilter}
                            onChange={(e) => setDeptFilter(e.target.value)}
                          >
                             <option value="all">All Departments</option>
                             {data.depts.map(d => (
                               <option key={d.id} value={d.id}>{d.name}</option>
                             ))}
                          </select>
                       </div>
                    </div>

                    {data.forms.length > 0 ? (
                      // Group forms by department
                      data.depts
                        .filter(d => deptFilter === 'all' || d.id.toString() === deptFilter.toString())
                        .map(dept => {
                          const deptForms = data.forms.filter(f => 
                            f.department === dept.id && 
                            (f.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             f.code.toLowerCase().includes(searchTerm.toLowerCase()))
                          );
                          
                          if (deptForms.length === 0) return null;

                          return (
                            <div key={dept.id} className="subject-group-wrapper">
                               <div className="subject-group-header">
                                  <h3 className="subject-group-title">{dept.name} Classes</h3>
                                  <span className="group-stats-tag">{deptForms.length} Units</span>
                               </div>
                               <div className="academics-card-grid">
                                  {deptForms.map(f => {
                                    const enrollmentCount = data.enrollments.filter(e => 
                                      e.form === f.id && e.academic_year === focusYearId
                                    ).length;

                                    return (
                                      <div key={f.id} className="academics-entity-card clickable-card" onClick={() => setSelectedFormId(f.id)} style={{ cursor: 'pointer' }}>
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{f.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">
                                              Active Class
                                           </div>
                                        </div>
                                        <div className="u-flex-col u-gap-2 u-mt-2">
                                           <div className="entity-meta-row">
                                              <Layers className="icon-sm" />
                                              <span>Organization Level: <span className="u-text-white">Form {f.name.split(' ')[1] || 'Unit'}</span></span>
                                           </div>
                                           <div className="card-stats-row">
                                              <div className={`stat-pill ${enrollmentCount > 0 ? 'active' : 'warning'}`}>
                                                 <Users className="icon-xs" />
                                                 <span>{enrollmentCount} Enrolled</span>
                                              </div>
                                              <div className="stat-pill">
                                                 <UserCheck className="icon-xs" />
                                                 <span>{f.capacity || '40'} Cap</span>
                                              </div>
                                           </div>
                                        </div>
                                        <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                           <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(f, 'form'); }}>
                                              <Settings className="icon-xs u-mr-2" /> Manage Class
                                           </PremiumButton>
                                           <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                               </div>
                            </div>
                          );
                        })
                    ) : (
                      <div className="empty-state-academics">
                         <Layers className="icon-lg u-mb-4 u-opacity-20" />
                         <p>Institutional forms or grade levels not found.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'forms' && selectedFormId && (
                  (() => {
                     const formData = data.forms.find(f => f.id === selectedFormId);
                     if (!formData) return null;
                     const formSubjects = data.subjects.filter(s => s.forms && s.forms.some(sf => sf.id === selectedFormId));
                     const formEnrollments = data.enrollments.filter(e => e.form === selectedFormId && e.academic_year === focusYearId);

                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedFormId(null)}>
                                &larr; Back to Classes
                              </PremiumButton>
                              <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(formData, 'form')}>
                                 <Settings className="icon-xs u-mr-2" /> Class Settings
                              </PremiumButton>
                           </div>

                           <div className="term-focus-header u-mb-8">
                              <div className="term-focus-main">
                                 <div className="term-focus-icon">
                                    <Layers size={24} />
                                 </div>
                                 <div className="term-focus-info">
                                    <h2 className="focus-title">{formData.name}</h2>
                                    <p className="focus-subtitle">Classroom Management & Statistics</p>
                                 </div>
                              </div>

                              <div className="term-focus-stats">
                                 <div className="focus-stat-item">
                                    <span className="stat-label">Enrollment</span>
                                    <div className="stat-value-group">
                                       <Users size={14} className="u-text-cyan-400" />
                                       <span className="stat-value">{formEnrollments.length} Students</span>
                                    </div>
                                 </div>
                                 <div className="focus-stat-divider" />
                                 <div className="focus-stat-item">
                                    <span className="stat-label">Class Code</span>
                                    <div className="stat-value-group">
                                       <Hash size={14} className="u-text-pink-400" />
                                       <span className="stat-value u-font-mono">{formData.code}</span>
                                    </div>
                                 </div>
                              </div>
                           </div>

                           <h3 className="admin-subtitle u-mb-4">Subjects Taught in {formData.name}</h3>
                           {formSubjects.length > 0 ? (
                             <div className="academics-card-grid">
                               {formSubjects.map(s => (
                                 <div key={s.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{s.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                         </div>
                                      </div>
                                      <div className="u-flex-row u-gap-2">
                                         {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                         {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                      </div>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics" style={{ minHeight: '150px' }}>
                               <BookOpen className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No subjects are currently mapped to this class.</p>
                             </div>
                           )}
                        </div>
                     );
                  })()
                )}

              </div>
            )}
        </main>
      </GlassCard>

      {/* MODALS */}
      <PremiumModal 
        isOpen={modalOpen === 'year'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Academic Year" : "Add Academic Year"}
        footer={
          <PremiumButton type="submit" form="year-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Initialize Year"}
          </PremiumButton>
        }
      >
        <form id="year-form" onSubmit={(e) => handleSubmit(e, 'year')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
          <div className="academics-input-group">
            <label className="academics-label">Year Label (e.g. 2026/2027)</label>
            <input name="year" required className="academics-input-premium" defaultValue={editingItem?.year} />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Start Date</label>
            <input name="starts_at" type="date" required className="academics-input-premium" defaultValue={editingItem?.starts_at} />
          </div>
          {/* Activation trigger moved to End Cycle dashboard */}
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'term'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Academic Term" : "Add Academic Term"}
        footer={
          <PremiumButton type="submit" form="term-form" loading={submitting} variant="primary" className="full-width">
             {editingItem ? "Commit Changes" : "Create Term"}
          </PremiumButton>
        }
      >
        <form id="term-form" onSubmit={(e) => handleSubmit(e, 'term')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
          <div className="academics-input-group">
            <label className="academics-label">
                Academic Year
            </label>
            <select 
                name="year" 
                required 
                className="academics-input-premium" 
                defaultValue={editingItem?.year || selectedYearId || ''}
                disabled={!!selectedYearId}
            >
              {data.years.map(y => <option key={y.id} value={y.id}>{y.year} {y.is_active ? '(Active)' : ''}</option>)}
            </select>
            {selectedYearId && <input type="hidden" name="year" value={selectedYearId} />}
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Term Identifier</label>
            {editingItem ? (
              <>
                <div className="academics-input-premium" style={{ padding: '0.6rem 1rem', borderRadius: '12px' }}>
                  {editingItem?.term_display || editingItem?.term}
                </div>
                <input type="hidden" name="term" value={editingItem?.term} />
              </>
            ) : (
              <select name="term" required className="academics-input-premium" defaultValue={editingItem?.term}>
                <option value="FIRST_TERM">First Term</option>
                <option value="SECOND_TERM">Second Term</option>
                <option value="THIRD_TERM">Third Term</option>
              </select>
            )}
          </div>
          {/* Removed direct 'Active Term' checkbox to prevent toggling active state from modal */}

          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Start Date</label>
              <input name="starts_on" type="date" className="academics-input-premium" defaultValue={editingItem?.starts_on || ''} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">End Date</label>
              <input name="ends_on" type="date" className="academics-input-premium" defaultValue={editingItem?.ends_on || ''} />
            </div>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Ended At (formal closure)</label>
            <input name="ended_at" type="date" className="academics-input-premium" defaultValue={editingItem?.ended_at || ''} readOnly style={{ opacity: 0.7, cursor: 'not-allowed' }} />
            <p className="u-text-tiny u-text-muted u-mt-1 u-italic">This value is managed via institutional Lifecycle transitions (End Cycle).</p>
          </div>
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'dept'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Department" : "Add Department"}
        footer={
          <PremiumButton type="submit" form="dept-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Create Department"}
          </PremiumButton>
        }
      >
        <form id="dept-form" onSubmit={(e) => handleSubmit(e, 'dept')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Department Name</label>
            <input name="name" required placeholder="e.g. JHS, Science" className="academics-input-premium" defaultValue={editingItem?.name} />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Head of Department (HOD)</label>
            <select name="head_of_department" className="academics-input-premium" defaultValue={editingItem?.head_of_department}>
              <option value="">Unassigned</option>
              {data.staff.map(member => (
                <option key={member.id} value={member.id}>
                  {member.full_name || `${member.user_first_name} ${member.user_last_name}`}
                </option>
              ))}
            </select>
          </div>
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'subject'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Institutional Subject" : "Add Institutional Subject"}
        footer={
          <PremiumButton type="submit" form="subject-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Update Subject Deployment" : "Deploy Subject"}
          </PremiumButton>
        }
      >
        <form id="subject-form" onSubmit={(e) => handleSubmit(e, 'subject')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Parent Department</label>
            <select name="department" required className="academics-input-premium" defaultValue={editingItem?.department || selectedDeptId || ''}>
              <option value="">Select Department</option>
              {data.depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Subject Name</label>
              <input name="name" required placeholder="e.g. Mathematics" className="academics-input-premium" defaultValue={editingItem?.name} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">Subject Code</label>
              <input name="code" required placeholder="e.g. MATH" className="academics-input-premium" defaultValue={editingItem?.code} />
            </div>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Curriculum Category</label>
            <select name="category" className="academics-input-premium" defaultValue={editingItem?.category}>
              <option value="ACADEMIC">Academic / Standard</option>
              <option value="VOCATIONAL">Vocational / Technical</option>
              <option value="INTERNAL">Institutional / Internal</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Subject Type</label>
            <div className="academics-radio-group">
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="CORE" defaultChecked={!editingItem || editingItem.is_core} /> Core
               </label>
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="ELECTIVE" defaultChecked={editingItem?.is_elective} /> Elective
               </label>
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="OPTIONAL" defaultChecked={!editingItem?.is_core && !editingItem?.is_elective} /> Optional
               </label>
            </div>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Map to Classes (Select Multiple)</label>
            <select name="forms" multiple className="academics-input-premium academics-multi-select" defaultValue={editingItem?.forms?.map(f => String(f.id)) || []}>
              {data.forms.map(f => (
                <option key={f.id} value={String(f.id)}>{f.name}</option>
              ))}
            </select>
            <p className="u-text-tiny u-text-text-muted u-mt-1 u-italic">Hold Ctrl (Cmd) to select multiple classes.</p>
          </div>
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'form'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Form / Class" : "Add Form / Class"}
        footer={
          <PremiumButton type="submit" form="class-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Add Class"}
          </PremiumButton>
        }
      >
        <form id="class-form" onSubmit={(e) => handleSubmit(e, 'form')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Department</label>
            <select name="department" required className="academics-input-premium" defaultValue={editingItem?.department || selectedDeptId || ''}>
              <option value="">Select Department</option>
              {data.depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Class Name</label>
              <input name="name" required placeholder="JHS 1A" className="academics-input-premium" defaultValue={editingItem?.name} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">Class Code</label>
              <input name="code" required placeholder="JHS1" className="academics-input-premium" defaultValue={editingItem?.code} />
            </div>
          </div>
          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Capacity / Size</label>
              <input name="capacity" type="number" className="academics-input-premium" defaultValue={editingItem?.capacity || 40} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">Next Class (for Promotion)</label>
              <select name="next_form" className="academics-input-premium" defaultValue={editingItem?.next_form}>
                <option value="">None / Graduating</option>
                {data.forms.filter(f => f.id !== editingItem?.id).map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </PremiumModal>

      {/* Deactivation confirmation modal */}
      {/* Deactivation modal moved to End Cycle dashboard */}

      <AuditBlockerModal 
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        blockers={auditBlockers}
        type={auditType}
      />

      <PremiumModal
        isOpen={calendarModalOpen}
        onClose={() => closeCalendarModal()}
        title={"Manage Term Calendar Days"}
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <PremiumButton variant="ghost" onClick={() => closeCalendarModal()}>Cancel</PremiumButton>
            <PremiumButton loading={calendarLoading} onClick={() => saveCalendarChanges()} variant="primary">Save Changes</PremiumButton>
          </div>
        }
      >
        <div className="academics-form-stack">
          <div className="calendar-bulk-controls u-flex-row u-gap-2 u-mb-3">
            <div className="academics-input-group" style={{ margin: 0 }}>
              <label className="academics-label">From</label>
              <input type="date" className="academics-input-premium" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
            </div>
            <div className="academics-input-group" style={{ margin: 0 }}>
              <label className="academics-label">To</label>
              <input type="date" className="academics-input-premium" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} />
            </div>
            <div className="academics-input-group" style={{ margin: 0 }}>
              <label className="academics-label">Apply Status</label>
              <select className="academics-input-premium" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                <option value="OPEN">Open</option>
                <option value="HOLIDAY">Holiday</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <PremiumButton variant="glass" onClick={() => applyRangeToDays()}>Apply to Range</PremiumButton>
            </div>
          </div>
          {calendarLoading && <div className="u-text-muted">Loading calendar days...</div>}
          {!calendarLoading && calendarDays.length === 0 && <div className="u-text-muted">No calendar days created for this term yet.</div>}

          {!calendarLoading && calendarDays.length > 0 && (
            <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
              <table className="calendar-days-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Label</th>
                  </tr>
                </thead>
                <tbody>
                      {calendarDays.map(d => (
                    <tr key={d.id}>
                      <td>{(formatDate(d.date, { weekday: true }) || d.date)}</td>
                      <td>
                        <select className="calendar-status-select" value={d.day_status} onChange={(e) => handleCalendarFieldChange(d.id, 'day_status', e.target.value)}>
                          <option value="OPEN">Open</option>
                          <option value="HOLIDAY">Holiday</option>
                          <option value="CLOSED">Closed</option>
                        </select>
                      </td>
                      <td>
                        <input className="calendar-label-input" value={d.label || ''} onChange={(e) => handleCalendarFieldChange(d.id, 'label', e.target.value)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </PremiumModal>
    </div>
  );
}
