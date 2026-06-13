import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  BookOpen, Map, GraduationCap, Building2, Layers, Plus, Calendar, Hash, User, Info, 
  Settings, Search, Filter, TrendingUp, Zap, Briefcase, Users, UserCheck, ShieldCheck, Check, Menu, X, AlertCircle, RefreshCcw,
  ArrowUpDown, ArrowUp, ArrowDown, MoreVertical, Eye, Edit2, Trash2, Download
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import Pagination from '../../components/Common/Pagination';
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer';
import { 
  getYears, getTerms, getDepartments, getForms, getSubjects, 
  createTerm, createDepartment, createForm, createSubject,
  updateTerm, updateDepartment, updateForm, updateSubject,
  deleteDepartment, deleteForm,
  generateCalendarDays,
  getSubjectMatrix,
  bulkAssignSubjects,
  cloneFormCurriculum
} from '../../api/admin/academics';

import { getCalendarDays, updateCalendarDay } from '../../api/admin/attendance';
import { apiGet } from '../../api/auth/client';
import { getEnrollments, getSubjectAssignments, getStaff, deleteEnrollment } from '../../api/admin/people';
import useTenantStore from '../../store/tenantStore';
import useAcademicStore from '../../store/academicStore';
import InstitutionalFocusBar from '../../components/Admin/InstitutionalFocusBar';
import AuditBlockerModal from '../../components/Admin/AuditBlockerModal';
import { PATHS } from '../../routes/paths';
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
  const navigate = useNavigate();
  const { isAuthenticated, roadmap, bootstrapAuth, user } = useAuthStore();
  const canDeleteAcademics = user?.role === 'ADMIN' || user?.vp_permissions?.can_delete_academics;
  const { schoolId } = useTenantStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'years');
  const { notify, confirm } = usePremiumNotification();
  const [data, setData] = useState({ 
    years: [], terms: [], depts: [], forms: [], subjects: [],
    enrollments: [], assignments: [], staff: [] 
  });
  const { focusYearId, focusTermId, hydrateFocus } = useAcademicStore();
  const [modalOpen, setModalOpen] = useState(null); // 'term', 'dept', 'form', 'subject'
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
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [recentSearchInput, setRecentSearchInput] = useState('');
  const [recentSearchQuery, setRecentSearchQuery] = useState('');
  const [recentSortKey, setRecentSortKey] = useState('student'); // 'student' | 'date_enrolled'
  const [recentSortDir, setRecentSortDir] = useState('asc'); // 'asc' | 'desc'
  const [recentPage, setRecentPage] = useState(1);
  const recentPageSize = 10;

  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [profileDrawerPerson, setProfileDrawerPerson] = useState(null);

  // Bulk matrix snapshot for selected department
  const [matrixSnapshot, setMatrixSnapshot] = useState(null);
  const [cloneFromFormId, setCloneFromFormId] = useState('');
  const [cloneToFormId, setCloneToFormId] = useState('');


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
    let tab = searchParams.get('tab');
    if (tab === 'forms' || tab === 'subjects') {
      tab = 'depts';
    }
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRecentSearchQuery(recentSearchInput.trim().toLowerCase());
      setRecentPage(1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [recentSearchInput]);

  useEffect(() => {
    setRecentPage(1);
  }, [selectedFormId, recentSortKey, recentSortDir]);

  const getStudentInitials = (name = '') => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'ST';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const normalizeEnrollmentStatus = (enrollment) => {
    const raw = enrollment?.status_display || enrollment?.status || (enrollment?.is_current ? 'Active' : 'Transferred');
    const label = String(raw || 'Pending').replace(/_/g, ' ').toLowerCase();
    if (label.includes('active') || label.includes('current')) return 'Active';
    if (label.includes('transfer') || label.includes('alumni') || label.includes('inactive')) return 'Transferred';
    if (label.includes('pending')) return 'Pending';
    return label.replace(/^./, (char) => char.toUpperCase()) || 'Pending';
  };

  const getEnrollmentDateValue = (enrollment) => enrollment?.created_at || enrollment?.date_enrolled || enrollment?.admission_date || enrollment?.updated_at || '';

  const buildStudentProfileFromEnrollment = (enrollment) => {
    const [firstName = '', ...restNames] = String(enrollment?.student_name || '').trim().split(/\s+/).filter(Boolean);
    return {
      id: enrollment?.student,
      uuid: enrollment?.student_uuid || enrollment?.uuid,
      user_first_name: enrollment?.user_first_name || firstName,
      user_last_name: enrollment?.user_last_name || restNames.join(' '),
      user_email: enrollment?.user_email || enrollment?.email || '',
      user_username: enrollment?.user_username || enrollment?.admission_number || '',
      admission_number: enrollment?.admission_number,
      gender: enrollment?.gender,
      form: enrollment?.form,
      form_name: enrollment?.form_name,
      department: enrollment?.department,
      department_name: enrollment?.department_name,
      is_active: normalizeEnrollmentStatus(enrollment) === 'Active',
      ...enrollment,
    };
  };

  const handleRecentSort = (key) => {
    if (recentSortKey === key) {
      setRecentSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setRecentSortKey(key);
      setRecentSortDir(key === 'date_enrolled' ? 'desc' : 'asc');
    }
  };

  const openEnrollmentProfile = (enrollment) => {
    setProfileDrawerPerson(buildStudentProfileFromEnrollment(enrollment));
    setProfileDrawerOpen(true);
  };

  const handleEditEnrollment = (enrollment) => {
    openEnrollmentProfile(enrollment);
  };

  const handleRemoveEnrollment = async (enrollment) => {
    const isConfirmed = await confirm(
      'Remove Enrollment',
      `Remove ${enrollment.student_name || 'this student'} from this class enrollment list? This action cannot be undone.`,
      { confirmText: 'Remove', variant: 'danger' }
    );
    if (!isConfirmed) return;

    setSubmitting(true);
    try {
      await deleteEnrollment(enrollment.id);
      notify('Enrollment removed successfully.', 'success');
      await fetchAll();
    } catch (err) {
      notify(err.message || 'Failed to remove enrollment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const exportEnrollmentsCsv = (enrollments, formName = 'class') => {
    const headers = ['Student', 'Admission Number', 'Gender', 'Date Enrolled', 'Status'];
    const rows = enrollments.map((enrollment) => [
      enrollment.student_name || '',
      enrollment.admission_number || '',
      enrollment.gender || '',
      formatDate(getEnrollmentDateValue(enrollment)) || '',
      normalizeEnrollmentStatus(enrollment),
    ]);
    const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${String(formName || 'class').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-enrollments.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e, type) => {
    if (submitting) return;
    e.preventDefault();

    if (type === 'year') {
      setError('Academic year creation and editing is disabled from this page.');
      return;
    }
    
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
        if (type === 'term') await updateTerm(editingItem.id, payload);
        if (type === 'dept') await updateDepartment(editingItem.id, payload);
        if (type === 'form') await updateForm(editingItem.id, payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.elements.forms.selectedOptions).map(opt => opt.value);
          await updateSubject(editingItem.id, payload);
        }
      } else {
        // CREATE MODE (POST)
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

  const handleDeleteDept = async (dept) => {
    const isConfirmed = await confirm(
      "Delete Department",
      `Are you sure you want to delete ${dept.name}? This action cannot be undone.`,
      { confirmText: 'Yes, Delete', variant: 'danger' }
    );
    if (!isConfirmed) return;
    
    setSubmitting(true);
    try {
      await deleteDepartment(dept.id);
      notify("Department deleted successfully.", "success");
      setSelectedDeptId(null);
      await fetchAll();
    } catch (err) {
      notify(err.message || "Failed to delete department.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteForm = async (form) => {
    const isConfirmed = await confirm(
      "Delete Class",
      `Are you sure you want to delete ${form.name}? This action cannot be undone.`,
      { confirmText: 'Yes, Delete', variant: 'danger' }
    );
    if (!isConfirmed) return;
    
    setSubmitting(true);
    try {
      await deleteForm(form.id);
      notify("Class deleted successfully.", "success");
      setSelectedFormId(null);
      await fetchAll();
    } catch (err) {
      notify(err.message || "Failed to delete class.", "error");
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
    if (type === 'year') {
      setError('Academic year editing is disabled from this page.');
      return;
    }
    setEditingItem(item);
    setModalOpen(type);
  };

   const openAddModal = (type) => {
    if (type === 'year') {
      setError('Academic year creation is disabled from this page.');
      return;
    }
    setEditingItem(null);
    setModalOpen(type);

    // Curriculum modal is department-wide
    if (type === 'class_curriculum') {
      const deptId = selectedDeptId;
      if (!deptId) return;

      setMatrixSnapshot(null);
      setSelectedCurriculumIds([]);

      (async () => {
        try {
          const res = await getSubjectMatrix(deptId);
          setMatrixSnapshot(res);

          const subjectRows = res?.subjects || [];
          const formsInDept = res?.forms || [];
          const formIdsInDept = new Set(formsInDept.map(f => String(f.id)));

          // Seed checkbox selection for the “assign to all forms in dept” meaning
          const selected = subjectRows
            .filter(sr => {
              const assigned = (sr.assigned_form_ids || []).map(String);
              return assigned.length > 0 && assigned.every(fid => formIdsInDept.has(fid));
            })
            .map(sr => sr.id);

          setSelectedCurriculumIds(selected);

          if (formsInDept.length >= 2) {
            setCloneFromFormId(String(formsInDept[0].id));
            setCloneToFormId(String(formsInDept[1].id));
          } else {
            setCloneFromFormId('');
            setCloneToFormId('');
          }
        } catch (err) {
          console.error('Failed to load curriculum matrix', err);
          setError(err.response?.data?.detail || err.message || 'Failed to load curriculum matrix');
        }
      })();
    }
  }


  const handleBulkCurriculumSave = async () => {
    const deptId = selectedDeptId;
    if (!deptId) return;

    setSubmitting(true);
    try {
      const snapshot = matrixSnapshot;
      const subjects = snapshot?.subjects || [];
      const forms = snapshot?.forms || data.forms.filter(f => f.department === deptId);
      const formIdsInDept = (forms || []).map(f => f.id);

      if (!Array.isArray(subjects) || subjects.length === 0) {
        throw new Error('No subjects loaded for this department.');
      }

      const matrix = {};
      for (const s of subjects) {
        const isSelected = selectedCurriculumIds.includes(s.id);
        matrix[s.id] = isSelected ? formIdsInDept : [];
      }

      const res = await bulkAssignSubjects(deptId, matrix);
      notify(res?.detail || 'Curriculum matrix updated successfully.', 'success');
      setModalOpen(null);
      await fetchAll();
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.detail || err.message || 'Failed to sync curriculum changes.';
      notify(msg, 'error');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };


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
      {profileDrawerOpen && profileDrawerPerson && (
        <PersonDetailDrawer
          person={profileDrawerPerson}
          role="STUDENT"
          onClose={() => {
            setProfileDrawerOpen(false);
            setProfileDrawerPerson(null);
          }}
          onUpdateSuccess={() => fetchAll()}
        />
      )}

      <InstitutionalFocusBar />

      <GlassCard hover={false} className="admin-glass-reduced academics-layout-canvas" style={{ minHeight: '750px', padding: '0' }}>
        <aside className={`academics-sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-brand">
             <ShieldCheck size={20} className="u-text-cyan-400" />
             <span>GOVERNANCE</span>
             <button
               type="button"
               className="sidebar-close-btn"
               onClick={() => setSidebarOpen(false)}
               aria-label="Close academics navigation"
             >
               <X size={16} />
             </button>
          </div>

          <nav className="sidebar-nav-group">
            <button 
              className={`sidebar-nav-item ${activeTab === 'years' ? 'active' : ''}`}
              onClick={() => { setActiveTab('years'); setSelectedYearId(null); setSelectedTermId(null); setSidebarOpen(false); }}
            >
              <Map size={18}/>
              <span>Sessions</span>
            </button>

            <button 
              className={`sidebar-nav-item ${activeTab === 'depts' ? 'active' : ''}`}
              onClick={() => { setActiveTab('depts'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); setSidebarOpen(false); }}
            >
              <Building2 size={18}/>
              <span>Departments</span>
            </button>

            <div className="sidebar-divider u-my-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }} />

            <button 
              className="sidebar-nav-item lifecycle-nav-btn"
              onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}
              style={{ color: 'var(--accent-gold)' }}
            >
              <RefreshCcw size={18}/>
              <span>Academic Lifecycle</span>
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
                <span className="breadcrumb-root" onClick={() => { setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }} style={{ cursor: 'pointer' }}>Academics</span>
                <span className="breadcrumb-divider">/</span>
                <span className={`breadcrumb-item ${!selectedDeptId ? 'active' : ''}`} onClick={() => { setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }} style={{ cursor: 'pointer' }}>{activeTab === 'years' ? 'Sessions' : 'Departments'}</span>
                
                {selectedDeptId && (
                  <>
                    <span className="breadcrumb-divider">/</span>
                    <span className={`breadcrumb-item ${!selectedFormId && !selectedSubjectId ? 'active' : ''}`} onClick={() => { setSelectedFormId(null); setSelectedSubjectId(null); }} style={{ cursor: 'pointer' }}>
                      {data.depts.find(d => d.id === selectedDeptId)?.name}
                    </span>
                  </>
                )}

                {selectedFormId && (
                  <>
                    <span className="breadcrumb-divider">/</span>
                    <span className="breadcrumb-item active">{data.forms.find(f => f.id === selectedFormId)?.name}</span>
                  </>
                )}

                {selectedSubjectId && !selectedFormId && (
                  <>
                    <span className="breadcrumb-divider">/</span>
                    <span className="breadcrumb-item active">{data.subjects.find(s => s.id === selectedSubjectId)?.name}</span>
                  </>
                )}
             </div>

             <div className="header-actions-group">
               <button className="sidebar-toggle-btn" onClick={toggleSidebar} aria-label="Toggle sidebar">
                 {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
               </button>
                {activeTab === 'depts' && !selectedDeptId && <PremiumButton onClick={() => openAddModal('dept')} size="sm" variant="primary"><Plus size={16}/> New Dept</PremiumButton>}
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
                               {/*
                               <PremiumButton
                                 onClick={() => { if (!isArchived && !hasActiveTerm) openAddModal('term'); }}
                                 size="sm"
                                 variant="primary"
                                 disabled={isArchived || hasActiveTerm}
                                 title={isArchived ? 'Cannot add term to an archived session' : (hasActiveTerm ? 'Cannot add a term while an active term exists' : '')}
                               >
                                 <Plus className="icon-sm icon-margin"/> Add Term
                               </PremiumButton>
                               */}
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

                                     <GlassCard className="academics-entity-card">
                                        <h4 className="admin-subtitle u-mb-2">Publication Status</h4>
                                        <div className="u-flex-col u-gap-2 u-mb-4">
                                           <div className="u-flex-center-between">
                                              <span className="u-text-tiny u-text-muted">Subject Results:</span>
                                              <span className={`academic-status-badge ${termData.results_released ? 'active' : ''}`}>
                                                 {termData.results_released ? 'RELEASED' : 'PENDING'}
                                              </span>
                                           </div>
                                           <div className="u-flex-center-between">
                                              <span className="u-text-tiny u-text-muted">Formal Reports:</span>
                                              <span className={`academic-status-badge ${termData.report_cards_released ? 'active' : ''}`}>
                                                 {termData.report_cards_released ? 'PUBLISHED' : 'PENDING'}
                                              </span>
                                           </div>
                                        </div>
                                        <PremiumButton 
                                           variant="glass" 
                                           size="sm" 
                                           fullWidth
                                           onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}
                                        >
                                           <RefreshCcw size={14} className="u-mr-2" /> Manage Publication
                                        </PremiumButton>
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
                            placeholder="Search Academics (Depts, Classes, Subjects)..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                    </div>

                    {data.depts.length > 0 ? (
                      <div className="academics-card-grid">
                        {data.depts
                        .filter(d => {
                           const searchLower = searchTerm.toLowerCase();
                           if (!searchLower) return true;
                           const matchesDept = d.name.toLowerCase().includes(searchLower);
                           const matchesClass = data.forms.some(f => f.department === d.id && (f.name.toLowerCase().includes(searchLower) || f.code.toLowerCase().includes(searchLower)));
                           const matchesSubject = data.subjects.some(s => s.department === d.id && (s.name.toLowerCase().includes(searchLower) || s.code.toLowerCase().includes(searchLower)));
                           return matchesDept || matchesClass || matchesSubject;
                        })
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

                     // NESTED VIEW: CLASS DETAIL
                     if (selectedFormId) {
                        const formData = data.forms.find(f => f.id === selectedFormId);
                        if (!formData) return null;
                        const formSubjects = data.subjects.filter(s => s.forms && s.forms.some(sf => sf.id === selectedFormId));
                        const formEnrollments = data.enrollments.filter(e => e.form === selectedFormId && e.academic_year === focusYearId);

                        const filteredFormEnrollments = (formEnrollments || []).filter((e) => {
                          if (!recentSearchQuery) return true;
                          const name = (e.student_name || '').toLowerCase();
                          const admission = (e.admission_number || '').toLowerCase();
                          return name.includes(recentSearchQuery) || admission.includes(recentSearchQuery);
                        });
                        const sortedFormEnrollments = [...filteredFormEnrollments].sort((a, b) => {
                          const aValue = recentSortKey === 'date_enrolled'
                            ? new Date(getEnrollmentDateValue(a) || 0).getTime()
                            : (a.student_name || '').toLowerCase();
                          const bValue = recentSortKey === 'date_enrolled'
                            ? new Date(getEnrollmentDateValue(b) || 0).getTime()
                            : (b.student_name || '').toLowerCase();
                          if (aValue < bValue) return recentSortDir === 'asc' ? -1 : 1;
                          if (aValue > bValue) return recentSortDir === 'asc' ? 1 : -1;
                          return 0;
                        });
                        const recentTotalPages = Math.max(1, Math.ceil(sortedFormEnrollments.length / recentPageSize));
                        const safeRecentPage = Math.min(recentPage, recentTotalPages);
                        const recentStartIndex = sortedFormEnrollments.length === 0 ? 0 : (safeRecentPage - 1) * recentPageSize;
                        const pagedFormEnrollments = sortedFormEnrollments.slice(recentStartIndex, recentStartIndex + recentPageSize);
                        const recentEndIndex = recentStartIndex + pagedFormEnrollments.length;
                        const SortIcon = ({ column }) => {
                          if (recentSortKey !== column) return <ArrowUpDown size={13} />;
                          return recentSortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;
                        };

                        return (
                           <div className="u-flex-col u-w-full fade-in">
                              <div className="u-flex-center-between u-mb-4">
                                 <PremiumButton variant="glass" size="sm" onClick={() => setSelectedFormId(null)}>
                                   &larr; Back to {deptData.name}
                                 </PremiumButton>
                                 <div className="u-flex-row u-gap-2">
                                   <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(formData, 'form')}>
                                      <Settings className="icon-xs u-mr-2" /> Class Settings
                                   </PremiumButton>
                                   {canDeleteAcademics && (!formData.student_count || formData.student_count === 0) && (
                                     <PremiumButton variant="danger" size="sm" onClick={() => handleDeleteForm(formData)}>
                                        Delete Class
                                     </PremiumButton>
                                   )}
                                   <PremiumButton variant="primary" size="sm" onClick={() => openAddModal('class_curriculum')}>
                                      <BookOpen className="icon-xs u-mr-2" /> Manage Curriculum
                                   </PremiumButton>
                                 </div>
                              </div>

                              <div className="term-focus-header u-mb-8">
                                 <div className="term-focus-main">
                                    <div className="term-focus-icon">
                                       <Layers size={24} />
                                    </div>
                                    <div className="term-focus-info">
                                       <h2 className="focus-title">{formData.name}</h2>
                                       <p className="focus-subtitle">Class Profile & Enrollment</p>
                                    </div>
                                 </div>
                                 <div className="term-focus-stats">
                                    <div className="focus-stat-item">
                                       <span className="stat-label">Enrollment</span>
                                       <div className="stat-value-group">
                                          <Users size={14} className="u-text-cyan-400" />
                                          <span className="stat-value">{formEnrollments.length}</span>
                                       </div>
                                    </div>
                                 </div>
                              </div>

                              <div className="class-detail-sections">
                                 <section className="class-subjects-panel">
                                    <h3 className="admin-subtitle">Offered Subjects ({formSubjects.length})</h3>
                                    <div className="class-subjects-list">
                                      {formSubjects.length > 0 ? (
                                        formSubjects.map(s => (
                                          <GlassCard key={s.id} className="class-subject-card clickable-card" onClick={() => setSelectedSubjectId(s.id)}>
                                             <div className="entity-card-header">
                                                <div className="entity-info-group">
                                                   <h4 className="admin-text-large">{s.name}</h4>
                                                   <span className="u-text-tiny u-text-muted">{s.code}</span>
                                                </div>
                                                <div className="academic-status-badge active">Core</div>
                                             </div>
                                          </GlassCard>
                                        ))
                                      ) : <p className="u-text-muted u-italic">No subjects mapped to this class.</p>}
                                    </div>
                                 </section>

                                 <section className="recent-enrollments-panel">
                                    <div className="recent-enrollments-header">
                                      <div>
                                        <h3 className="admin-subtitle">Recent Enrollments ({formEnrollments.length})</h3>
                                        <p className="recent-enrollments-subtitle">Search, sort, export, and open student profiles.</p>
                                      </div>
                                      <PremiumButton variant="glass" size="sm" onClick={() => exportEnrollmentsCsv(sortedFormEnrollments, formData.name)}>
                                        <Download className="icon-xs u-mr-2" /> Export CSV
                                      </PremiumButton>
                                    </div>

                                    <div className="academics-students-table-card">
                                      <div className="academics-students-table-toolbar">
                                        <div className="academics-students-search">
                                          <Search size={16} className="academics-students-search__icon" />
                                          <input
                                            type="text"
                                            placeholder="Search student by name or admission number..."
                                            className="academics-students-search__input"
                                            value={recentSearchInput}
                                            onChange={(e) => setRecentSearchInput(e.target.value)}
                                          />
                                        </div>
                                        <div className="academics-students-count">
                                          Showing {sortedFormEnrollments.length === 0 ? 0 : recentStartIndex + 1}-{recentEndIndex} of {sortedFormEnrollments.length}
                                        </div>
                                      </div>

                                      {formEnrollments.length > 0 ? (
                                        <>
                                          <div className="academics-students-table-wrap">
                                            <table className="academics-students-table">
                                              <thead>
                                                <tr>
                                                  <th>
                                                    <button type="button" className="academics-sort-btn" onClick={() => handleRecentSort('student')}>
                                                      Student <SortIcon column="student" />
                                                    </button>
                                                  </th>
                                                  <th>Admission Number</th>
                                                  <th>Gender</th>
                                                  <th>
                                                    <button type="button" className="academics-sort-btn" onClick={() => handleRecentSort('date_enrolled')}>
                                                      Date Enrolled <SortIcon column="date_enrolled" />
                                                    </button>
                                                  </th>
                                                  <th>Status</th>
                                                  <th className="actions-col">Actions</th>
                                                </tr>
                                              </thead>
                                              <tbody>
                                                {pagedFormEnrollments.length > 0 ? pagedFormEnrollments.map((e) => {
                                                  const status = normalizeEnrollmentStatus(e);
                                                  return (
                                                    <tr key={e.id} className="academics-students-row" onClick={() => openEnrollmentProfile(e)} tabIndex={0}>
                                                      <td data-label="Student">
                                                        <div className="academics-student-identity">
                                                          <span className="academics-student-avatar">{getStudentInitials(e.student_name)}</span>
                                                          <span className="academics-students-name">{e.student_name || '—'}</span>
                                                        </div>
                                                      </td>
                                                      <td data-label="Admission Number">
                                                        <span className="academics-students-id">{e.admission_number || '—'}</span>
                                                      </td>
                                                      <td data-label="Gender">{e.gender || '—'}</td>
                                                      <td data-label="Date Enrolled">{formatDate(getEnrollmentDateValue(e)) || '—'}</td>
                                                      <td data-label="Status">
                                                        <span className={`enrollment-status-badge ${status.toLowerCase()}`}>{status}</span>
                                                      </td>
                                                      <td data-label="Actions" className="academics-row-actions" onClick={(event) => event.stopPropagation()}>
                                                        <div className="academics-actions-menu">
                                                          <button type="button" className="academics-kebab-btn" aria-label={`Actions for ${e.student_name || 'student'}`}>
                                                            <MoreVertical size={16} />
                                                          </button>
                                                          <div className="academics-actions-popover">
                                                            <button type="button" onClick={() => openEnrollmentProfile(e)}><Eye size={14} /> View profile</button>
                                                            <button type="button" onClick={() => handleEditEnrollment(e)}><Edit2 size={14} /> Edit</button>
                                                            <button type="button" className="danger" onClick={() => handleRemoveEnrollment(e)}><Trash2 size={14} /> Remove</button>
                                                          </div>
                                                        </div>
                                                      </td>
                                                    </tr>
                                                  );
                                                }) : (
                                                  <tr>
                                                    <td colSpan="6" className="academics-empty-table-cell">No enrollments match your search.</td>
                                                  </tr>
                                                )}
                                              </tbody>
                                            </table>
                                          </div>
                                          <div className="academics-students-pagination">
                                            <span>{sortedFormEnrollments.length === 0 ? '0-0' : `${recentStartIndex + 1}-${recentEndIndex}`} of {sortedFormEnrollments.length}</span>
                                            <div className="academics-pagination-actions">
                                              <button type="button" onClick={() => setRecentPage((page) => Math.max(1, page - 1))} disabled={safeRecentPage <= 1}>Prev</button>
                                              <button type="button" onClick={() => setRecentPage((page) => Math.min(recentTotalPages, page + 1))} disabled={safeRecentPage >= recentTotalPages}>Next</button>
                                            </div>
                                          </div>
                                        </>
                                      ) : (
                                        <p className="u-text-muted u-italic">No students enrolled for this session.</p>
                                      )}
                                    </div>
                                 </section>
                              </div>
                           </div>
                        );
                     }

                     // NESTED VIEW: SUBJECT DETAIL
                     if (selectedSubjectId) {
                        const subjectData = data.subjects.find(s => s.id === selectedSubjectId);
                        if (!subjectData) return null;
                        const subjectForms = subjectData.forms || [];
                        const subjectAssignments = data.assignments.filter(a => a.subject === selectedSubjectId && a.term === focusTermId);

                        return (
                           <div className="u-flex-col u-w-full fade-in">
                              <div className="u-flex-center-between u-mb-4">
                                 <PremiumButton variant="glass" size="sm" onClick={() => setSelectedSubjectId(null)}>
                                   &larr; Back to {deptData.name}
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
                                       <p className="focus-subtitle">Curriculum & Deployment</p>
                                    </div>
                                 </div>
                              </div>

                              <div className="academics-card-grid">
                                 <div className="u-flex-col u-gap-4">
                                    <h3 className="admin-subtitle">Deployed Classes ({subjectForms.length})</h3>
                                    {subjectForms.map(f => (
                                      <GlassCard key={f.id} className="academics-entity-card clickable-card" onClick={() => setSelectedFormId(f.id)}>
                                         <div className="entity-card-header">
                                            <div className="entity-info-group">
                                               <h4 className="admin-text-large">{f.name}</h4>
                                               <span className="u-text-tiny u-text-muted">{f.code}</span>
                                            </div>
                                         </div>
                                      </GlassCard>
                                    ))}
                                 </div>
                                 <div className="u-flex-col u-gap-4">
                                    <h3 className="admin-subtitle">Assigned Teachers ({subjectAssignments.length})</h3>
                                    {subjectAssignments.map(a => (
                                      <GlassCard key={a.id} className="academics-entity-card">
                                         <div className="entity-card-header">
                                            <div className="entity-info-group">
                                               <h4 className="admin-text-large">{a.teacher_name}</h4>
                                               <span className="u-text-tiny u-text-muted">In {data.forms.find(f => f.id === a.form)?.name}</span>
                                            </div>
                                         </div>
                                      </GlassCard>
                                    ))}
                                 </div>
                              </div>
                           </div>
                        );
                     }

                     // DEFAULT VIEW: DEPARTMENT DETAIL
                     const deptForms = data.forms.filter(f => f.department === selectedDeptId);
                     const deptSubjects = data.subjects.filter(s => s.department === selectedDeptId);
                     
                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedDeptId(null)}>
                                &larr; Back to Departments
                              </PremiumButton>
                              <div className="u-flex-row u-gap-2">
                                {canDeleteAcademics && (!deptData.student_count || deptData.student_count === 0) && (
                                  <PremiumButton variant="danger" size="sm" onClick={() => handleDeleteDept(deptData)}>
                                    Delete Department
                                  </PremiumButton>
                                )}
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
                                 <div key={f.id} className="academics-entity-card clickable-card" onClick={() => setSelectedFormId(f.id)}>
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
                                      <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(f, 'form'); }}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Class
                                      </PremiumButton>
                                      <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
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
                                 <div key={s.id} className="academics-entity-card clickable-card" onClick={() => setSelectedSubjectId(s.id)}>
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
                                      <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(s, 'subject'); }}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Subject
                                      </PremiumButton>
                                      <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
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
              </div>
            )}

        </main>
      </GlassCard>

      {/* MODALS */}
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
            <select 
              name="department" 
              required 
              className="academics-input-premium" 
              defaultValue={editingItem?.department || selectedDeptId || ''}
              onChange={(e) => {
                // If the user changes dept manually in the modal, we should probably update filtering
                // but since selectedDeptId is usually set from the card, we'll respect that first.
              }}
            >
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
            <select 
              name="forms" 
              multiple 
              className="academics-input-premium academics-multi-select" 
              defaultValue={editingItem?.forms?.map(f => String(f.id || f)) || []}
              style={{ minHeight: '180px' }}
            >
              {data.forms
                .filter(f => {
                   // Filter by department context
                   const targetDeptId = editingItem?.department || selectedDeptId;
                   if (!targetDeptId) return true; // Show all if no context
                   return String(f.department) === String(targetDeptId);
                })
                .map(f => (
                <option key={f.id} value={String(f.id)}>{f.name}</option>
              ))}
            </select>
            <p className="u-text-tiny u-text-text-muted u-mt-1 u-italic">Only showing classes in the selected department. Hold Ctrl (Cmd) to select multiple.</p>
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

      <PremiumModal 
        isOpen={modalOpen === 'class_curriculum'} 
        onClose={() => setModalOpen(null)} 
        title="Manage Class Curriculum (Department Bulk)"
        footer={
          <PremiumButton onClick={() => handleBulkCurriculumSave()} loading={submitting} variant="primary" className="full-width">
            Save Curriculum (Bulk)
          </PremiumButton>
        }
      >
        <div className="academics-form-stack">
           <p className="u-text-tiny u-text-muted u-mb-4">
             Select multiple subjects. Selected subjects will be assigned across <strong>all forms in this department</strong>.
           </p>

           <div className="u-flex-col u-gap-3 u-mb-5" style={{ padding: '12px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
             <div className="u-flex-center-between">
               <h4 className="admin-subtitle" style={{ margin: 0 }}>Clone Form Curriculum</h4>
               <span className="u-text-tiny u-text-muted">Department-safe</span>
             </div>
             <div className="u-grid u-grid-cols-3 u-gap-3">
               <div className="academics-input-group" style={{ margin: 0 }}>
                 <label className="academics-label">From</label>
                 <select className="academics-input-premium" value={cloneFromFormId} onChange={(e) => setCloneFromFormId(e.target.value)}>
                   {(matrixSnapshot?.forms || data.forms.filter(f => f.department === selectedDeptId)).map(f => (
                     <option key={f.id} value={f.id}>{f.name}</option>
                   ))}
                 </select>
               </div>
               <div className="academics-input-group" style={{ margin: 0 }}>
                 <label className="academics-label">To</label>
                 <select className="academics-input-premium" value={cloneToFormId} onChange={(e) => setCloneToFormId(e.target.value)}>
                   {(matrixSnapshot?.forms || data.forms.filter(f => f.department === selectedDeptId)).map(f => (
                     <option key={f.id} value={f.id}>{f.name}</option>
                   ))}
                 </select>
               </div>
               <div className="academics-input-group" style={{ margin: 0, display: 'flex', alignItems: 'flex-end' }}>
                 <PremiumButton
                   variant="glass"
                   loading={submitting}
                   onClick={async () => {
                     try {
                       if (!selectedDeptId) return;
                       if (!cloneFromFormId || !cloneToFormId) {
                         notify('Select both From and To forms.', 'warning');
                         return;
                       }
                       const res = await cloneFormCurriculum(selectedDeptId, cloneFromFormId, cloneToFormId);
                       notify(res?.detail || 'Curriculum cloned successfully.', 'success');

                       const fresh = await getSubjectMatrix(selectedDeptId);
                       setMatrixSnapshot(fresh);

                       const subjectRows = fresh?.subjects || [];
                       const formsInDept = fresh?.forms || [];
                       const formIdsInDept = new Set(formsInDept.map(ff => String(ff.id)));
                       const selected = subjectRows
                         .filter(sr => {
                           const assigned = (sr.assigned_form_ids || []).map(String);
                           return assigned.length > 0 && assigned.every(fid => formIdsInDept.has(fid));
                         })
                         .map(sr => sr.id);
                       setSelectedCurriculumIds(selected);
                     } catch (err) {
                       const msg = err.response?.data?.detail || err.message || 'Failed to clone curriculum.';
                       notify(msg, 'error');
                       setError(msg);
                     }
                   }}
                 >
                   Clone
                 </PremiumButton>
               </div>
             </div>
           </div>

           <div className="curriculum-checkbox-grid">
              {(matrixSnapshot?.subjects || data.subjects.filter(s => s.department === selectedDeptId)).map(s => (
                  <label key={s.id} className="curriculum-checkbox-item">
                     <input 
                       type="checkbox" 
                       checked={selectedCurriculumIds.includes(s.id)} 
                       onChange={(e) => {
                          const checked = e.target.checked;
                          if (checked) {
                            setSelectedCurriculumIds(prev => [...prev, s.id]);
                          } else {
                            setSelectedCurriculumIds(prev => prev.filter(id => id !== s.id));
                          }
                       }}
                     />
                     <div className="item-label-group">
                        <span className="item-name">{s.name}</span>
                        <span className="item-code">{s.code}</span>
                     </div>
                  </label>
                ))}
           </div>

           {error && (
             <div className="ft-feedback error u-mt-4">
                <AlertCircle size={14} />
                <span>{error}</span>
             </div>
           )}
        </div>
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
