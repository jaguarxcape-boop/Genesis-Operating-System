import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  BookOpen, Map, GraduationCap, Building2, Layers, Plus, Calendar, Hash, User, Info,
  Settings, Search, Filter, TrendingUp, Zap, Briefcase, Users, UserCheck, ShieldCheck, Check, Menu, X, AlertCircle, RefreshCcw,
  ArrowUpDown, ArrowUp, ArrowDown, MoreVertical, Eye, Edit2, Trash2, Download, List, LayoutGrid, UserX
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
  cloneFormCurriculum,
  ensureNextAcademicYearForThirdTerm,
  getGradingWindows, createGradingWindow, updateGradingWindow, deleteGradingWindow,
} from '../../api/admin/academics';

import { getCalendarDays, updateCalendarDay } from '../../api/admin/attendance';
import { apiGet, apiPost } from '../../api/auth/client';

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
  
  const isSuperOrAdmin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const hasPerm = (perm) => user?.permissions?.includes(perm) || false;
  const canManageAcademics = isSuperOrAdmin || hasPerm('academics.manage_academics');
  const canManageCalendar = canManageAcademics || hasPerm('academics.manage_academic_calendar');
  const canManageCurriculum = canManageAcademics || hasPerm('academics.manage_curriculum');
  
  const canDeleteAcademics = user?.role === 'ADMIN' || canManageAcademics || hasPerm('academics.manage_curriculum');
  const { schoolId } = useTenantStore();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const getInitialTab = () => {
    const requested = searchParams.get('tab');
    if (requested) {
      if (requested === 'years' && canManageCalendar) return requested;
      if (requested === 'depts' && canManageCurriculum) return requested;
    }
    if (canManageCalendar) return 'years';
    if (canManageCurriculum) return 'depts';
    return 'none';
  };
  
  const [activeTab, setActiveTab] = useState(getInitialTab());
  const [viewMode, setViewMode] = useState('list');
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
  const [ensuringNextYear, setEnsuringNextYear] = useState(false);

  // Grading Windows state
  const [gradingWindows, setGradingWindows] = useState([]);
  const [gradingWindowsLoading, setGradingWindowsLoading] = useState(false);
  const [windowModalOpen, setWindowModalOpen] = useState(false);
  const [editingWindow, setEditingWindow] = useState(null);
  const [windowForm, setWindowForm] = useState({
    name: '', starts_at: '', ends_at: '',
    ca_editing_allowed: false, exam_editing_allowed: false
  });
  const [windowSubmitting, setWindowSubmitting] = useState(false);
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

  // Subject Elective Roster Modal State
  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [rosterSubject, setRosterSubject] = useState(null);
  const [rosterForm, setRosterForm] = useState(null);
  const [rosterList, setRosterList] = useState([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [isLoadingRoster, setIsLoadingRoster] = useState(false);
  const [isSavingRoster, setIsSavingRoster] = useState(false);

  // Bulk matrix snapshot for selected department
  const [matrixSnapshot, setMatrixSnapshot] = useState(null);
  const [cloneFromFormId, setCloneFromFormId] = useState('');
  const [cloneToFormId, setCloneToFormId] = useState('');



  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        getYears(), getTerms(), getDepartments(), getForms(), getSubjects(),
        getEnrollments(), getSubjectAssignments(), getStaff()
      ]);
      const getValue = (res) => res.status === 'fulfilled' ? res.value : [];
      const [y, t, d, f, s, e, a, staff] = results.map(getValue);
      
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

  // Seed Django CSRF cookie so subsequent admin lifecycle POSTs don't fail with "CSRF cookie not set".
  useEffect(() => {
    if (!isAuthenticated) return;

    // One-time best-effort: if cookie already exists, endpoint is a no-op.
    // Protected endpoint ensures only admin/VP can hit it.
    (async () => {
      try {
        await apiGet('/csrf/seed/');
      } catch (err) {
        // Non-fatal: POSTs will still fail if CSRF isn't set, but we avoid hard blocking page load.
        console.debug('CSRF seed failed (non-fatal):', err);
      }
    })();
  }, [isAuthenticated]);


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

    if (type === 'subject' && payload.code) {
      const deptId = payload.department || selectedDeptId;
      if (deptId) {
        const deptObj = data.depts.find(d => String(d.id) === String(deptId));
        if (deptObj) {
          const deptName = deptObj.name || '';
          const words = deptName.trim().split(/\s+/);
          let initials = '';
          if (words.length === 1) {
            initials = deptName.length <= 4 ? deptName.toUpperCase() : deptName.substring(0, 3).toUpperCase();
          } else {
            initials = words.map(w => w[0]).join('').toUpperCase();
          }
          let currentCode = payload.code.trim().toUpperCase();
          const suffix = `-${initials}`;
          if (!currentCode.endsWith(suffix)) {
            currentCode = `${currentCode}${suffix}`;
          }
          payload.code = currentCode;
        }
      }
    }

    if (type === 'subject') {
      const subType = payload.subject_type;
      payload.is_core = subType === 'CORE';
      payload.is_elective = subType === 'ELECTIVE';
      delete payload.subject_type;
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
      const errorData = err?.response?.data;
      const errorMsg =
        errorData?.detail ||
        errorData?.name?.[0] ||
        errorData?.code?.[0] ||
        (typeof errorData === 'string' ? errorData : null) ||
        err.message ||
        `Failed to ${editingItem ? 'update' : 'create'} ${type}`;

      setError(errorMsg);
      notify(errorMsg, 'error');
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

  const openSubjectRosterModal = async (subject, form) => {
    setRosterSubject(subject);
    setRosterForm(form);
    setRosterSearch('');
    setIsLoadingRoster(true);
    setRosterModalOpen(true);
    try {
      const res = await apiGet(`/academics/subjects/${subject.id}/roster/?form_id=${form.id}`);
      setRosterList(res.roster || []);
    } catch (err) {
      notify(err.message || 'Failed to load class roster for this subject.', 'error');
      setRosterModalOpen(false);
    } finally {
      setIsLoadingRoster(false);
    }
  };

  const toggleRosterStudent = (studentId) => {
    setRosterList(prev => prev.map(item =>
      item.student_id === studentId ? { ...item, is_enrolled: !item.is_enrolled } : item
    ));
  };

  const toggleSelectAllRoster = (selectAll) => {
    setRosterList(prev => prev.map(item => ({ ...item, is_enrolled: selectAll })));
  };

  const saveSubjectRoster = async () => {
    if (!rosterSubject || !rosterForm) return;
    setIsSavingRoster(true);
    try {
      const selectedStudentIds = rosterList.filter(item => item.is_enrolled).map(item => item.student_id);
      const res = await apiPost(`/academics/subjects/${rosterSubject.id}/roster/`, {
        form_id: rosterForm.id,
        student_ids: selectedStudentIds
      });
      notify(res.detail || 'Subject roster updated successfully.', 'success');
      setRosterModalOpen(false);
    } catch (err) {
      notify(err?.response?.data?.detail || err.message || 'Failed to save subject roster.', 'error');
    } finally {
      setIsSavingRoster(false);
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
    setError(null);
    setEditingItem(item);
    setModalOpen(type);
  };

  const handleEnsureNextAcademicYear = async () => {
    setEnsuringNextYear(true);
    try {
      const res = await ensureNextAcademicYearForThirdTerm();
      notify(
        res?.created
          ? (res?.detail || 'Next Academic Year created.')
          : (res?.detail || 'Next Academic Year already exists.'),
        'success'
      );
      await fetchAll();
    } catch (err) {
      notify(err?.response?.data?.detail || err.message || 'Failed to ensure next academic year.', 'error');
    } finally {
      setEnsuringNextYear(false);
    }
  };

  const openAddModal = (type) => {
    if (type === 'year') {
      setError('Academic year creation is disabled from this page.');
      return;
    }
    setError(null);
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

  const fetchGradingWindows = async (termId) => {
    if (!termId) return;
    setGradingWindowsLoading(true);
    try {
      const res = await getGradingWindows(termId);
      setGradingWindows(res?.results || (Array.isArray(res) ? res : []));
    } catch (err) {
      console.error('Failed to load grading windows:', err);
    } finally {
      setGradingWindowsLoading(false);
    }
  };

  // Load grading windows whenever the selected term changes
  useEffect(() => {
    if (selectedTermId) {
      fetchGradingWindows(selectedTermId);
    } else {
      setGradingWindows([]);
    }
  }, [selectedTermId]);


  // Returns sensible defaults: opens now, closes in 7 days
  const getWindowFormDefaults = () => {
    const toLocal = (d) => {
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const now = new Date();
    const later = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return { name: '', starts_at: toLocal(now), ends_at: toLocal(later), ca_editing_allowed: false, exam_editing_allowed: false };
  };

  const handleWindowSave = async () => {
    if (!windowForm.name || !windowForm.starts_at || !windowForm.ends_at) {
      notify({ type: 'error', message: 'Name, start and end date/time are required.' });
      return;
    }
    setWindowSubmitting(true);
    try {
      const payload = {
        ...windowForm,
        term: selectedTermId,
        starts_at: new Date(windowForm.starts_at).toISOString(),
        ends_at: new Date(windowForm.ends_at).toISOString(),
      };
      let saved;
      if (editingWindow) {
        saved = await updateGradingWindow(editingWindow.id, payload);
        setGradingWindows(prev => prev.map(w => w.id === saved.id ? saved : w));
        notify({ type: 'success', message: 'Grading window updated.' });
      } else {
        saved = await createGradingWindow(payload);
        setGradingWindows(prev => [...prev, saved]);
        notify({ type: 'success', message: 'Grading window opened.' });
      }
      setWindowModalOpen(false);
    } catch (err) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to save grading window.';
      notify({ type: 'error', message: msg });
    } finally {
      setWindowSubmitting(false);
    }
  };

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
    const fromTs = new Date(rangeFrom).setHours(0, 0, 0, 0);
    const toTs = new Date(rangeTo).setHours(23, 59, 59, 999);
    if (isNaN(fromTs) || isNaN(toTs) || fromTs > toTs) {
      notify('Invalid date range: Start cannot be after End.', 'warning');
      return;
    }

    let updated = 0;
    calendarDays.forEach(d => {
      const dayTs = new Date(d.date).setHours(12, 0, 0, 0);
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
            {canManageCalendar && (
              <button
                className={`sidebar-nav-item ${activeTab === 'years' ? 'active' : ''}`}
                onClick={() => { setActiveTab('years'); setSelectedYearId(null); setSelectedTermId(null); setSidebarOpen(false); }}
              >
                <Map size={18} />
                <span>Sessions</span>
              </button>
            )}

            {canManageCurriculum && (
              <button
                className={`sidebar-nav-item ${activeTab === 'depts' ? 'active' : ''}`}
                onClick={() => { setActiveTab('depts'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); setSidebarOpen(false); }}
              >
                <Building2 size={18} />
                <span>Departments</span>
              </button>
            )}

            {(canManageCalendar || canManageCurriculum) && (
              <div className="sidebar-divider u-my-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }} />
            )}

            {canManageCalendar && (
              <button
                className="sidebar-nav-item lifecycle-nav-btn"
                onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}
                style={{ color: 'var(--accent-gold)' }}
              >
                <RefreshCcw size={18} />
                <span>Academic Lifecycle</span>
              </button>
            )}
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
           
              {activeTab === 'depts' && !selectedDeptId && <PremiumButton onClick={() => openAddModal('dept')} size="sm" variant="primary"><Plus size={16} /> New Dept</PremiumButton>}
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
                  <>
                    <div className="u-flex-center-between u-mb-4">
                      <div className="u-text-muted">Sessions</div>

                      {(() => {
                        const activeTerm = data.terms.find(t => t.id === focusTermId) || null;
                        if (!activeTerm) return null;

                        const candidateStrings = [
                          activeTerm?.term,
                          activeTerm?.term_code,
                          activeTerm?.term_display,
                          activeTerm?.termDisplay,
                          activeTerm?.name,
                          activeTerm?.code,
                          activeTerm?.identifier,
                        ]
                          .filter(v => v !== null && v !== undefined)
                          .map(v => String(v).toUpperCase());

                        const isThirdTerm = candidateStrings.some(s =>
                          s === 'THIRD_TERM' ||
                          s.includes('THIRD_TERM') ||
                          s.includes('THIRD TERM') ||
                          s === 'THIRD'
                        );

                        return isThirdTerm ? (
                          <PremiumButton
                            variant="primary"
                            size="sm"
                            onClick={handleEnsureNextAcademicYear}
                            loading={ensuringNextYear}
                            disabled={!!ensuringNextYear}
                            title="Create/verify the next (inactive) Academic Year for promotions destination persistence"
                          >
                            <Zap size={14} className="u-mr-2" /> Create/Verify Next Year
                          </PremiumButton>
                        ) : null;
                      })()}
                    </div>

                    <div className="academics-years-container">
                      {(() => {
                        const activeYears = data.years.filter(y => y.is_active);
                        const pastYears = data.years.filter(y => !y.is_active);
                        
                        return (
                          <>
                            {activeYears.map(y => {
                              const terms = data.terms.filter(t => t.year === y.id);
                              const activeTerm = terms.find(t => t.is_active);
                              
                              let progress = 5;
                              if (activeTerm) {
                                const termStr = (activeTerm.term || activeTerm.name || '').toUpperCase();
                                if (termStr.includes('FIRST') || termStr.includes('1')) progress = 33;
                                else if (termStr.includes('SECOND') || termStr.includes('2')) progress = 66;
                                else if (termStr.includes('THIRD') || termStr.includes('3')) progress = 95;
                                else progress = 50;
                              }
                              
                              return (
                                <div key={y.id} className="year-hero-card" onClick={() => setSelectedYearId(y.id)}>
                                  <div className="hero-header">
                                    <div className="hero-title-group">
                                      <h2 className="hero-title">{y.year}</h2>
                                      <span className="hero-badge active">ACTIVE</span>
                                    </div>
                                    <div className="hero-stats-grid">
                                      <div className="hero-stat">
                                        <span className="stat-label">Current Term</span>
                                        <span className="stat-value">{activeTerm ? (activeTerm.term || activeTerm.name || 'Active') : 'Not Set'}</span>
                                      </div>
                                      <div className="hero-stat">
                                        <span className="stat-label">Total Terms</span>
                                        <span className="stat-value">{terms.length}</span>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <div className="hero-progress-section">
                                    <div className="progress-header">
                                      <span className="progress-label">Academic Year Timeline</span>
                                      <span className="progress-percent">{progress}%</span>
                                    </div>
                                    <div className="progress-track">
                                      <div className="progress-fill" style={{ width: `${progress}%` }}></div>
                                    </div>
                                  </div>
                                  
                                  <div className="hero-footer">
                                    <span className="hero-footer-text">Commences: {formatDate(y.starts_at) || y.starts_at}</span>
                                    <button className="hero-action-btn">Manage Terms &rarr;</button>
                                  </div>
                                </div>
                              );
                            })}
                            
                            {pastYears.length > 0 && (
                              <div className="past-years-section">
                                <h3 className="section-subtitle">Archived Sessions</h3>
                                <div className="academics-card-grid past-years-grid">
                                  {pastYears.map(y => (
                                    <div
                                      key={y.id}
                                      className="academics-entity-card clickable-card historical-card"
                                      onClick={() => setSelectedYearId(y.id)}
                                      style={{ cursor: 'pointer' }}
                                    >
                                      <div className="entity-card-header">
                                        <div className="entity-info-group">
                                          <h4 className="admin-text-large">{y.year}</h4>
                                          <div className="entity-meta-row">
                                            <Calendar className="icon-sm" />
                                            <span>Commenced: {formatDate(y.starts_at) || y.starts_at}</span>
                                          </div>
                                        </div>
                                        <span className="academic-status-badge historical">
                                          {y.year_status || 'ARCHIVED'}
                                        </span>
                                      </div>
            
                                      <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                        <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                                          {data.terms.filter(t => t.year === y.id).length} Terms
                                        </span>
                                        <span className="u-text-tiny u-uppercase u-text-text-muted">View details &rarr;</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </>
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

                          let progress = 0;
                          if (termData.starts_on && termData.ends_on) {
                            const start = new Date(termData.starts_on).getTime();
                            const end = new Date(termData.ends_on).getTime();
                            const now = new Date().getTime();
                            if (now >= end) progress = 100;
                            else if (now <= start) progress = 0;
                            else progress = Math.round(((now - start) / (end - start)) * 100);
                          }
                          const statusLabel = getTermStatusLabel(termData);

                          return (
                            <div className="premium-term-dashboard">
                              {/* BACK & ACTIONS */}
                              <div className="u-flex-center-between u-mb-4">
                                <PremiumButton variant="glass" size="sm" onClick={() => setSelectedTermId(null)}>
                                  &larr; Back to {yearData.year} Terms
                                </PremiumButton>
                              </div>

                              {/* HERO SECTION */}
                              <div className="premium-hero">
                                <div className="premium-hero-header">
                                  <div className="premium-hero-title-group">
                                    <h1 className="premium-hero-title">{termData.term_display || termData.term}</h1>
                                    <span className="premium-hero-subtitle">Operational Period &bull; {yearData.year} Academic Year</span>
                                  </div>
                                  <div className={`premium-status-badge ${statusLabel.toLowerCase()}`}>
                                    <div className="premium-status-dot" />
                                    {statusLabel}
                                  </div>
                                </div>
                                
                                {/* TIMELINE */}
                                <div className="premium-timeline-container">
                                  <div className="premium-timeline-labels">
                                    <span>{formatDate(termData.starts_on) || 'Start Pending'}</span>
                                    <span>{progress}%</span>
                                    <span>{formatDate(termData.ends_on) || 'End Pending'}</span>
                                  </div>
                                  <div className="premium-timeline-track">
                                    <div className="premium-timeline-progress" style={{ width: `${progress}%` }}>
                                      <div className="premium-timeline-indicator" />
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* QUICK ACTIONS */}
                              {!isArchived && !isTermClosed(termData) && (
                                <div className="premium-actions-toolbar">
                                  <button
                                    className="premium-btn premium-btn-primary"
                                    onClick={() => openCalendarModal(termData.id)}
                                  >
                                    <Calendar className="premium-icon" /> Manage Calendar
                                  </button>
                                  <button
                                    className="premium-btn premium-btn-secondary"
                                    onClick={() => handleGenerateCalendar(termData.id)}
                                    disabled={!termData.starts_on || !termData.ends_on || submitting}
                                  >
                                    <RefreshCcw className={`premium-icon ${submitting ? 'fa-spin' : ''}`} /> Generate Calendar Days
                                  </button>
                                  <button
                                    className="premium-btn premium-btn-secondary"
                                    onClick={() => handleEdit(termData, 'term')}
                                    disabled={termData.is_active}
                                  >
                                    <Settings className="premium-icon" /> Modify Settings
                                  </button>
                                </div>
                              )}

                              {/* KPI SECTION */}
                              <div className="premium-kpi-grid">
                                <div className="premium-kpi-card">
                                  <div className="premium-kpi-header">
                                    <Users size={16} /> Max Attendance Days
                                  </div>
                                  <div className="premium-kpi-value">{termData.total_attendance_possible || 0}</div>
                                  <div className="premium-kpi-sub">Expected active attendance days</div>
                                </div>
                                <div className="premium-kpi-card">
                                  <div className="premium-kpi-header">
                                    <Briefcase size={16} /> Active Teachers
                                  </div>
                                  <div className="premium-kpi-value">{termAssignments.length}</div>
                                  <div className="premium-kpi-sub">Total teachers deployed</div>
                                </div>
                               
                              </div>

                              {/* PUBLICATION STATUS */}
                              <div className="premium-section">
                                <h2 className="premium-section-title">Publication Status</h2>
                                <div className="premium-row-list">
                                  <div className="premium-row-item">
                                    <div className="premium-row-info">
                                      <div className="premium-row-icon-box"><BookOpen size={20} /></div>
                                      <div className="premium-row-details">
                                        <span className="premium-row-title">Subject Results</span>
                                        <span className="premium-row-desc">Raw continuous assessment and exam scores</span>
                                      </div>
                                    </div>
                                    <div className="premium-row-action">
                                      <div className={`premium-status-badge ${termData.results_released ? 'active' : 'pending'}`}>
                                        <div className="premium-status-dot" />
                                        {termData.results_released ? 'RELEASED' : 'PENDING'}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="premium-row-item">
                                    <div className="premium-row-info">
                                      <div className="premium-row-icon-box"><GraduationCap size={20} /></div>
                                      <div className="premium-row-details">
                                        <span className="premium-row-title">Formal Reports</span>
                                        <span className="premium-row-desc">Generated student terminal report cards</span>
                                      </div>
                                    </div>
                                    <div className="premium-row-action">
                                      <div className={`premium-status-badge ${termData.report_cards_released ? 'active' : 'pending'}`}>
                                        <div className="premium-status-dot" />
                                        {termData.report_cards_released ? 'PUBLISHED' : 'PENDING'}
                                      </div>
                                      <button 
                                        className="premium-btn premium-btn-secondary"
                                        onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}
                                      >
                                        <Settings size={14} className="u-mr-2" /> Manage
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>

                               

                              {/* GRADING WINDOWS */}
                              <div className="premium-section">
                                <div className="u-flex-center-between u-mb-3">
                                  <h2 className="premium-section-title" style={{ marginBottom: 0 }}>Grading Windows</h2>
                                  {!isArchived && !termData.is_locked && (
                                    <button
                                      className="premium-btn premium-btn-primary"
                                      style={{ fontSize: '0.8rem', padding: '6px 14px' }}
                                      onClick={() => {
                                        setEditingWindow(null);
                                        setWindowForm(getWindowFormDefaults());
                                        setWindowModalOpen(true);
                                      }}
                                    >
                                      <Plus size={14} className="u-mr-1" /> Open Window
                                    </button>
                                  )}
                                </div>

                                {termData.is_locked && (
                                  <div className="premium-row-item" style={{ background: 'rgba(239,68,68,0.08)', borderRadius: '8px', padding: '10px 14px', marginBottom: '10px' }}>
                                    <span style={{ color: '#f87171', fontSize: '0.85rem' }}>🔒 This term is locked. Grading windows cannot be modified.</span>
                                  </div>
                                )}

                                {gradingWindowsLoading ? (
                                  <p className="u-text-muted u-italic">Loading windows…</p>
                                ) : gradingWindows.length === 0 ? (
                                  <div className="premium-row-item" style={{ background: 'rgba(245,158,11,0.08)', borderRadius: '8px', padding: '10px 14px' }}>
                                    <span style={{ color: '#fbbf24', fontSize: '0.85rem' }}>⚠️ No grading windows are defined. Teachers cannot submit grades until a window is opened.</span>
                                  </div>
                                ) : (
                                  <div className="academics-table-card">
                                    <table className="academics-data-table">
                                      <thead>
                                        <tr>
                                          <th>NAME</th>
                                          <th>OPENS</th>
                                          <th>CLOSES</th>
                                          <th>CA</th>
                                          <th>EXAM</th>
                                          <th>STATUS</th>
                                          {!termData.is_locked && <th className="u-text-right">ACTIONS</th>}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {gradingWindows.map(w => {
                                          const statusLabel = w.is_active ? 'ACTIVE' : new Date(w.ends_at) < new Date() ? 'EXPIRED' : 'UPCOMING';
                                          const statusColor = w.is_active ? '#34d399' : statusLabel === 'EXPIRED' ? '#6b7280' : '#60a5fa';
                                          return (
                                            <tr key={w.id}>
                                              <td className="u-font-bold u-text-white">{w.name}</td>
                                              <td style={{ fontSize: '0.8rem' }}>{new Date(w.starts_at).toLocaleString()}</td>
                                              <td style={{ fontSize: '0.8rem' }}>{new Date(w.ends_at).toLocaleString()}</td>
                                              <td><span style={{ color: w.ca_editing_allowed ? '#34d399' : '#6b7280' }}>{w.ca_editing_allowed ? '✓' : '–'}</span></td>
                                              <td><span style={{ color: w.exam_editing_allowed ? '#34d399' : '#6b7280' }}>{w.exam_editing_allowed ? '✓' : '–'}</span></td>
                                              <td><span className={`premium-status-badge ${statusLabel.toLowerCase()}`} style={{ color: statusColor, borderColor: statusColor, fontSize: '0.7rem' }}><span className="premium-status-dot" style={{ background: statusColor }} />{statusLabel}</span></td>
                                              {!termData.is_locked && (
                                                <td className="u-text-right">
                                                  <div className="u-flex-row u-gap-1.5 u-justify-end">
                                                    <button type="button" className="action-icon-btn glass" title="Edit" onClick={() => {
                                                      setEditingWindow(w);
                                                      setWindowForm({
                                                        name: w.name,
                                                        starts_at: w.starts_at.slice(0, 16),
                                                        ends_at: w.ends_at.slice(0, 16),
                                                        ca_editing_allowed: w.ca_editing_allowed,
                                                        exam_editing_allowed: w.exam_editing_allowed,
                                                      });
                                                      setWindowModalOpen(true);
                                                    }}><Edit2 size={13} /><span>Edit</span></button>
                                                    <button type="button" className="action-icon-btn" style={{ color: '#f87171' }} title="Delete" onClick={async () => {
                                                      const ok = await confirm(
                                                        'Delete Window',
                                                        `Delete "${w.name}"? Teachers will immediately lose access if this window is active.`,
                                                        { confirmText: 'Delete', variant: 'danger' }
                                                      );
                                                      if (!ok) return;
                                                      try {
                                                        await deleteGradingWindow(w.id);
                                                        setGradingWindows(prev => prev.filter(x => x.id !== w.id));
                                                        notify({ type: 'success', message: 'Grading window deleted.' });
                                                      } catch (err) {
                                                        notify({ type: 'error', message: err.data?.error || err.message || 'Failed to delete grading window.' });
                                                      }
                                                    }}><Trash2 size={13} /><span>Delete</span></button>
                                                  </div>
                                                </td>
                                              )}
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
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
                  <div className="academics-stats-tags-row u-mb-4">
                    <span className="academics-tag-pill">
                      <Building2 size={13} className="u-text-cyan-400" />
                      <span className="tag-label">Departments:</span>
                      <span className="tag-value">{data.depts.length}</span>
                    </span>
                    <span className="academics-tag-pill">
                      <Layers size={13} className="u-text-purple-400" />
                      <span className="tag-label">Classes:</span>
                      <span className="tag-value">{data.forms.length}</span>
                    </span>
                  </div>

                  <div className="academics-filter-bar u-flex-center-between u-w-full u-gap-4 u-flex-wrap">
                    <div className="search-input-wrapper u-flex-1" style={{ maxWidth: '450px' }}>
                      <Search size={16} />
                      <input
                        type="text"
                        placeholder="Search Academics (Depts, Classes, Subjects)..."
                        className="academics-search-input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </div>
                    <div className="academics-view-toggle">
                      <button
                        type="button"
                        className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                        onClick={() => setViewMode('list')}
                        title="Compact List View"
                      >
                        <List size={16} /> List View
                      </button>
                      <button
                        type="button"
                        className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                        onClick={() => setViewMode('grid')}
                        title="Card Grid View"
                      >
                        <LayoutGrid size={16} /> Grid View
                      </button>
                    </div>
                  </div>

                  {data.depts.length > 0 ? (
                    viewMode === 'list' ? (
                      <div className="academics-table-card">
                        <table className="academics-data-table">
                          <thead>
                            <tr>
                              <th>🏢 DEPT</th>
                              <th>👤 HOD</th>
                              <th>📚 CLASSES</th>
                              <th>🎓 SUBJECTS</th>
                              <th>👥 STUDENTS</th>
                              <th className="u-text-right">⚙️ ACTIONS</th>
                            </tr>
                          </thead>
                          <tbody>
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
                                  <tr key={d.id} className="academics-table-row clickable-row" onClick={() => setSelectedDeptId(d.id)}>
                                    <td>
                                      <div className="u-flex-row u-items-center u-gap-2.5">
                                        <div className="dept-icon-circle">
                                          <Building2 size={15} className="u-text-cyan-400" />
                                        </div>
                                        <span className="row-title-main">{d.name}</span>
                                      </div>
                                    </td>
                                    <td>
                                      {d.head_of_department_name ? (
                                        <div className="u-flex-row u-items-center u-gap-1.5">
                                          <UserCheck size={14} className="u-text-emerald-400" />
                                          <span className="u-text-white u-font-medium u-text-sm">{d.head_of_department_name}</span>
                                        </div>
                                      ) : (
                                        <span className="unassigned-hod-pill" title="No Head of Department assigned">
                                          <UserX size={13} />
                                          <span>None</span>
                                        </span>
                                      )}
                                    </td>
                                    <td>
                                      <span className="table-stat-badge" title={`${deptForms} Classes`}>
                                        <Layers size={13} className="u-mr-1 u-text-cyan-400" /> {deptForms}
                                      </span>
                                    </td>
                                    <td>
                                      <span className="table-stat-badge" title={`${deptSubjects} Subjects`}>
                                        <GraduationCap size={13} className="u-mr-1 u-text-purple-400" /> {deptSubjects}
                                      </span>
                                    </td>
                                    <td>
                                      <span className="table-stat-badge" title={`${d.student_count || 0} Students`}>
                                        <Users size={13} className="u-mr-1 u-text-cyan-400" /> {d.student_count || 0}
                                      </span>
                                    </td>
                                    <td className="u-text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="u-flex-row u-gap-1.5 u-justify-end">
                                        <button type="button" className="action-icon-btn glass" onClick={() => handleEdit(d, 'dept')} title="Modify Department">
                                          <Edit2 size={13} />
                                          <span>Edit</span>
                                        </button>
                                        <button type="button" className="action-icon-btn primary" onClick={() => { setSelectedDeptId(d.id); openAddModal('subject'); }} title="Manage Subjects">
                                          <GraduationCap size={13} />
                                          <span>Subjects</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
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
                                      {d.head_of_department_name ? (
                                        <>
                                          <User className="icon-sm u-text-cyan-400" />
                                          <span>HOD: <span className="u-text-white">{d.head_of_department_name}</span></span>
                                        </>
                                      ) : (
                                        <span className="unassigned-hod-pill" title="No Head of Department assigned">
                                          <UserX size={14} />
                                          <span>Vacant</span>
                                        </span>
                                      )}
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
                                  <div className="stat-pill active">
                                    <Users className="icon-xs" />
                                    <span>{d.student_count || 0} Students</span>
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
                    )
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
                    const formSubjects = data.subjects.filter(s => s.forms && s.forms.some(fid => String(fid) === String(selectedFormId)));
                    const formEnrollments = (data.enrollments || []).filter(e => String(e.form) === String(selectedFormId) && (e.is_current || (focusYearId && String(e.academic_year) === String(focusYearId))));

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
                        <div className="academics-detail-nav-bar">
                          <PremiumButton variant="glass" size="sm" onClick={() => setSelectedFormId(null)}>
                            &larr; Back to {deptData.name}
                          </PremiumButton>
                          <div className="academics-nav-actions-group">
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
                                <span className="stat-value">{formEnrollments.length || formData.student_count || 0}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="class-detail-sections">
                          <section className="class-subjects-panel u-mb-8">
                            <h3 className="admin-subtitle u-mb-3">🎓 Offered Subjects ({formSubjects.length})</h3>
                            {formSubjects.length > 0 ? (
                              <div className="academics-table-card">
                                <table className="academics-data-table">
                                  <thead>
                                    <tr>
                                      <th>🎓 SUBJECT</th>
                                      <th>🔢 CODE</th>
                                      <th>🏷️ TYPE</th>
                                      <th className="u-text-right">⚙️ ACTIONS</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {formSubjects.map(s => (
                                      <tr key={s.id}>
                                        <td className="u-font-bold u-text-white">{s.name}</td>
                                        <td><span className="academics-tag-pill">{s.code}</span></td>
                                        <td>
                                          {s.is_core ? (
                                            <span className="subject-type-badge core">CORE</span>
                                          ) : (
                                            <span className="subject-type-badge elective">ELECTIVE</span>
                                          )}
                                        </td>
                                        <td className="u-text-right">
                                          <div className="u-flex-row u-gap-2 u-justify-end u-items-center">
                                            {!s.is_core && (
                                              <button
                                                type="button"
                                                className="action-icon-btn glass u-text-purple-300"
                                                onClick={() => openSubjectRosterModal(s, formData)}
                                                title="Assign specific students to this elective track"
                                              >
                                                <Users size={14} />
                                                <span>👥 Manage Roster</span>
                                              </button>
                                            )}
                                            <button type="button" className="action-icon-btn glass" onClick={() => setSelectedSubjectId(s.id)} title="View Subject Profile">
                                              <span>👁️ View</span>
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="u-text-muted u-italic u-py-4">No subjects mapped to this class.</p>
                            )}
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
                    const subjectForms = (subjectData.forms || [])
                      .map(fid => data.forms.find(f => f.id === fid))
                      .filter(Boolean);
                    const subjectAssignments = data.assignments.filter(a => a.subject === selectedSubjectId && a.term === focusTermId);

                    return (
                      <div className="u-flex-col u-w-full fade-in">
                        <div className="academics-detail-nav-bar">
                          <PremiumButton variant="glass" size="sm" onClick={() => setSelectedSubjectId(null)}>
                            &larr; Back to {deptData.name}
                          </PremiumButton>
                          <div className="academics-nav-actions-group">
                            <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(subjectData, 'subject')}>
                              <Settings className="icon-xs u-mr-2" /> Curriculum Settings
                            </PremiumButton>
                          </div>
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

                        <div className="u-flex-col u-gap-6 u-w-full">
                          <div className="u-flex-col u-gap-2">
                            <h3 className="admin-subtitle">📚 Deployed Classes ({subjectForms.length})</h3>
                            {subjectForms.length > 0 ? (
                              <div className="academics-table-card">
                                <table className="academics-data-table">
                                  <thead>
                                    <tr>
                                      <th>📚 CLASS</th>
                                      <th>🔢 CODE</th>
                                      <th className="u-text-right">⚙️ ACTIONS</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {subjectForms.map(f => (
                                      <tr key={f.id}>
                                        <td className="u-font-bold u-text-white">{f.name}</td>
                                        <td><span className="academics-tag-pill">{f.code}</span></td>
                                        <td className="u-text-right">
                                          <button className="action-icon-btn glass" onClick={() => setSelectedFormId(f.id)} title="View Class Profile">
                                            <span>👁️ View</span>
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="u-text-muted u-italic u-py-4">No classes deployed for this subject.</p>
                            )}
                          </div>

                          <div className="u-flex-col u-gap-2">
                            <h3 className="admin-subtitle">👤 Assigned Teachers ({subjectAssignments.length})</h3>
                            {subjectAssignments.length > 0 ? (
                              <div className="academics-table-card">
                                <table className="academics-data-table">
                                  <thead>
                                    <tr>
                                      <th>👤 TEACHER</th>
                                      <th>📚 ASSIGNED CLASS</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {subjectAssignments.map(a => {
                                      const assignedClass = data.forms.find(f => f.id === a.form)?.name || 'Unknown Class';
                                      const teacherProfile = data.staff.find(t => t.id === a.teacher);
                                      const profilePicUrl = teacherProfile?.profile_picture;
                                      const initial = (a.teacher_name || 'T')[0];

                                      return (
                                        <tr key={a.id}>
                                          <td>
                                            <div className="teacher-avatar-cell">
                                              <div className="teacher-avatar-container">
                                                {profilePicUrl ? (
                                                  <img src={profilePicUrl} alt={a.teacher_name} className="teacher-avatar-img" />
                                                ) : (
                                                  <div className="teacher-avatar-fallback">{initial}</div>
                                                )}
                                              </div>
                                              <span className="u-font-bold u-text-white">{a.teacher_name}</span>
                                            </div>
                                          </td>
                                          <td><span className="academics-tag-pill">📚 {assignedClass}</span></td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="u-text-muted u-italic u-py-4">No teachers currently assigned to this subject.</p>
                            )}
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
                      <div className="academics-detail-nav-bar">
                        <PremiumButton variant="glass" size="sm" onClick={() => setSelectedDeptId(null)}>
                          &larr; Back to Departments
                        </PremiumButton>
                        <div className="academics-nav-actions-group">
                          {canDeleteAcademics && (!deptData.student_count || deptData.student_count === 0) && (
                            <PremiumButton variant="danger" size="sm" onClick={() => handleDeleteDept(deptData)}>
                              Delete Department
                            </PremiumButton>
                          )}
                          <PremiumButton onClick={() => openAddModal('form')} size="sm" variant="primary">
                            <Plus className="icon-sm icon-margin" /> Add Class
                          </PremiumButton>
                          <PremiumButton onClick={() => openAddModal('subject')} size="sm" variant="primary">
                            <Plus className="icon-sm icon-margin" /> Add Subject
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
                              {deptData.head_of_department_name ? (
                                <>
                                  <User size={14} className="u-text-cyan-400" />
                                  <span className="stat-value">{deptData.head_of_department_name}</span>
                                </>
                              ) : (
                                <span className="unassigned-hod-pill" title="No Head of Department assigned">
                                  <UserX size={14} />
                                  <span>Vacant</span>
                                </span>
                              )}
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
                      <div className="u-flex-center-between u-mb-4">
                        <h3 className="admin-subtitle">Classes in {deptData.name}</h3>
                        <div className="academics-view-toggle">
                          <button
                            type="button"
                            className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                            onClick={() => setViewMode('list')}
                            title="Compact List View"
                          >
                            <List size={16} /> List View
                          </button>
                          <button
                            type="button"
                            className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                            onClick={() => setViewMode('grid')}
                            title="Card Grid View"
                          >
                            <LayoutGrid size={16} /> Grid View
                          </button>
                        </div>
                      </div>
                      {deptForms.length > 0 ? (
                        viewMode === 'list' ? (
                          <div className="academics-table-card u-mb-8">
                            <table className="academics-data-table">
                              <thead>
                                <tr>
                                  <th>📚 CLASS</th>
                                  <th>🔢 CODE</th>
                                  <th>👥 STUDENTS</th>
                                  <th className="u-text-right">⚙️ ACTIONS</th>
                                </tr>
                              </thead>
                              <tbody>
                                {deptForms.map(f => (
                                  <tr key={f.id} className="academics-table-row clickable-row" onClick={() => setSelectedFormId(f.id)}>
                                    <td>
                                      <div className="u-flex-row u-items-center u-gap-2.5">
                                        <div className="dept-icon-circle">
                                          <Layers size={15} className="u-text-cyan-400" />
                                        </div>
                                        <span className="row-title-main">{f.name}</span>
                                      </div>
                                    </td>
                                    <td><span className="u-font-mono u-text-cyan-300 u-bg-slate-800/80 u-px-2 u-py-1 u-rounded u-text-xs">{f.code}</span></td>
                                    <td>
                                      <span className="table-stat-badge" title={`${f.student_count || 0} Students`}>
                                        <Users size={13} className="u-mr-1 u-text-cyan-400" /> {f.student_count || 0}
                                      </span>
                                    </td>
                                    <td className="u-text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="u-flex-row u-gap-1.5 u-justify-end">
                                        <button type="button" className="action-icon-btn glass" onClick={() => handleEdit(f, 'form')} title="Modify Class">
                                          <Edit2 size={13} />
                                          <span>Edit</span>
                                        </button>
                                        <button type="button" className="action-icon-btn primary" onClick={() => setSelectedFormId(f.id)} title="View Details">
                                          <Eye size={13} />
                                          <span>View</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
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
                                    <div className="entity-meta-row u-mt-1">
                                      <Users className="icon-sm u-text-cyan-400" />
                                      <span>Students: <span className="u-text-white u-font-semibold">{f.student_count || 0}</span></span>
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
                        )
                      ) : (
                        <div className="empty-state-academics u-mb-6" style={{ minHeight: '150px' }}>
                          <Layers className="icon-lg u-mb-4 u-opacity-20" />
                          <p>No classes registered in this department.</p>
                        </div>
                      )}

                      {/* Render Subjects */}
                      <h3 className="admin-subtitle u-mb-4 u-mt-4">Subjects in {deptData.name}</h3>
                      {deptSubjects.length > 0 ? (
                        viewMode === 'list' ? (
                          <div className="academics-table-card">
                            <table className="academics-data-table">
                              <thead>
                                <tr>
                                  <th>🎓 SUBJECT</th>
                                  <th>🔢 CODE</th>
                                  <th>🏷️ TYPE</th>
                                  <th className="u-text-right">⚙️ ACTIONS</th>
                                </tr>
                              </thead>
                              <tbody>
                                {deptSubjects.map(s => (
                                  <tr key={s.id} className="academics-table-row clickable-row" onClick={() => setSelectedSubjectId(s.id)}>
                                    <td>
                                      <div className="u-flex-row u-items-center u-gap-2.5">
                                        <div className="dept-icon-circle">
                                          <GraduationCap size={15} className="u-text-cyan-400" />
                                        </div>
                                        <span className="row-title-main">{s.name}</span>
                                      </div>
                                    </td>
                                    <td><span className="u-font-mono u-text-cyan-300 u-bg-slate-800/80 u-px-2 u-py-1 u-rounded u-text-xs">{s.code}</span></td>
                                    <td>
                                      {s.is_core ? (
                                        <span className="subject-type-badge core">CORE</span>
                                      ) : (
                                        <span className="subject-type-badge elective">ELECTIVE</span>
                                      )}
                                    </td>
                                    <td className="u-text-right" onClick={(e) => e.stopPropagation()}>
                                      <div className="u-flex-row u-gap-1.5 u-justify-end">
                                        <button type="button" className="action-icon-btn glass" onClick={() => handleEdit(s, 'subject')} title="Modify Subject">
                                          <Edit2 size={13} />
                                          <span>Edit</span>
                                        </button>
                                        <button type="button" className="action-icon-btn primary" onClick={() => setSelectedSubjectId(s.id)} title="View Details">
                                          <Eye size={13} />
                                          <span>View</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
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
                                    {s.is_core ? (
                                      <span className="subject-type-badge core">CORE</span>
                                    ) : (
                                      <span className="subject-type-badge elective">ELECTIVE</span>
                                    )}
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
                        )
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
        onClose={() => { setModalOpen(null); setError(null); }}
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
        onClose={() => { setModalOpen(null); setError(null); }}
        title={editingItem ? "Modify Department" : "Add Department"}
        footer={
          <PremiumButton type="submit" form="dept-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Create Department"}
          </PremiumButton>
        }
      >
        <form id="dept-form" onSubmit={(e) => handleSubmit(e, 'dept')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
          <div className="academics-input-group">
            <label className="academics-label">Department Name</label>
            <input name="name" required placeholder="e.g. JHS, Science, or Finance" className="academics-input-premium" defaultValue={editingItem?.name} />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Department Type</label>
            <select name="category" className="academics-input-premium" defaultValue={editingItem?.category || 'ACADEMIC'}>
              <option value="ACADEMIC">Academic / Teaching</option>
              <option value="ADMINISTRATIVE">Administrative / Non-Teaching</option>
            </select>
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
        onClose={() => { setModalOpen(null); setError(null); }}
        title={editingItem ? "Modify Institutional Subject" : "Add Institutional Subject"}
        footer={
          <PremiumButton type="submit" form="subject-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Update Subject Deployment" : "Deploy Subject"}
          </PremiumButton>
        }
      >
        <form id="subject-form" onSubmit={(e) => handleSubmit(e, 'subject')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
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
            <label className="academics-label">Enrollment & Assignment Type</label>
            <div className="academics-radio-group u-flex-col u-gap-2">
              <label className="academics-radio-option">
                <input type="radio" name="subject_type" value="CORE" defaultChecked={!editingItem || editingItem.is_core} />
                <span><strong className="u-text-white">Core Subject</strong> (Universal: Mandatory for all students enrolled in the class)</span>
              </label>
              <label className="academics-radio-option">
                <input type="radio" name="subject_type" value="ELECTIVE" defaultChecked={editingItem && !editingItem.is_core} />
                <span><strong className="u-text-white">Elective Subject</strong> (Selective: Assigned to specific students or language tracks)</span>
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
        onClose={() => { setModalOpen(null); setError(null); }}
        title={editingItem ? "Modify Form / Class" : "Add Form / Class"}
        footer={
          <PremiumButton type="submit" form="class-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Add Class"}
          </PremiumButton>
        }
      >
        <form id="class-form" onSubmit={(e) => handleSubmit(e, 'form')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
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

      {/* Grading Window create / edit modal */}
      <PremiumModal
        isOpen={windowModalOpen}
        onClose={() => setWindowModalOpen(false)}
        title={editingWindow ? 'Edit Grading Window' : 'Open Grading Window'}
        size="md"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '4px 0' }}>

          {/* Quick Presets */}
          {!editingWindow && (
            <div>
              <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted, #94a3b8)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quick Preset</p>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[{label: 'CA Only', ca: true, exam: false}, {label: 'Exam Only', ca: false, exam: true}, {label: 'Both', ca: true, exam: true}].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setWindowForm(f => ({ ...f, ca_editing_allowed: p.ca, exam_editing_allowed: p.exam, name: f.name || p.label }))}
                    style={{
                      padding: '5px 14px', fontSize: '0.78rem', borderRadius: '20px', cursor: 'pointer', border: '1px solid',
                      borderColor: (windowForm.ca_editing_allowed === p.ca && windowForm.exam_editing_allowed === p.exam) ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                      background: (windowForm.ca_editing_allowed === p.ca && windowForm.exam_editing_allowed === p.exam) ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.04)',
                      color: (windowForm.ca_editing_allowed === p.ca && windowForm.exam_editing_allowed === p.exam) ? '#38bdf8' : '#94a3b8',
                      transition: 'all 0.15s',
                    }}
                  >{p.label}</button>
                ))}
              </div>
            </div>
          )}

          {/* Name */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Window Name *</label>
            <input
              className="academics-search-input"
              type="text"
              placeholder="e.g. CA Entry – Week 3"
              value={windowForm.name}
              onChange={e => setWindowForm(f => ({ ...f, name: e.target.value }))}
            />
          </div>

          {/* Dates */}
          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
              <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Opens *</label>
              <input
                className="academics-search-input"
                type="datetime-local"
                value={windowForm.starts_at}
                onChange={e => setWindowForm(f => ({ ...f, starts_at: e.target.value }))}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
              <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Closes *</label>
              <input
                className="academics-search-input"
                type="datetime-local"
                value={windowForm.ends_at}
                onChange={e => setWindowForm(f => ({ ...f, ends_at: e.target.value }))}
              />
            </div>
          </div>

          {/* Duration hint + end-date guard */}
          {(() => {
            if (!windowForm.starts_at || !windowForm.ends_at) return null;
            const start = new Date(windowForm.starts_at);
            const end = new Date(windowForm.ends_at);
            const diffMs = end - start;
            if (diffMs <= 0) {
              return (
                <div style={{ fontSize: '0.8rem', color: '#f87171', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '-10px' }}>
                  ⚠️ Close time must be after open time.
                </div>
              );
            }
            const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const parts = [];
            if (diffDays > 0) parts.push(`${diffDays}d`);
            if (diffHours > 0) parts.push(`${diffHours}h`);
            return (
              <div style={{ fontSize: '0.8rem', color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '-10px' }}>
                ✓ Window open for <strong style={{ color: '#6ee7b7' }}>{parts.join(' ') || 'less than an hour'}</strong>
              </div>
            );
          })()}

          {/* Styled Toggle Switches */}
          <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
            {[{key: 'ca_editing_allowed', label: 'CA editing'}, {key: 'exam_editing_allowed', label: 'Exam editing'}].map(({key, label}) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', userSelect: 'none' }}>
                <span
                  role="switch"
                  aria-checked={windowForm[key]}
                  onClick={() => setWindowForm(f => ({ ...f, [key]: !f[key] }))}
                  style={{
                    display: 'inline-block', width: '40px', height: '22px', borderRadius: '11px', position: 'relative',
                    background: windowForm[key] ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                    transition: 'background 0.2s', flexShrink: 0,
                    boxShadow: windowForm[key] ? '0 0 8px rgba(56,189,248,0.4)' : 'none',
                  }}
                >
                  <span style={{
                    position: 'absolute', top: '3px', left: windowForm[key] ? '21px' : '3px',
                    width: '16px', height: '16px', borderRadius: '50%',
                    background: '#fff', transition: 'left 0.2s',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  }} />
                </span>
                <span style={{ fontSize: '0.875rem', color: windowForm[key] ? '#e2e8f0' : '#94a3b8', transition: 'color 0.2s' }}>Allow {label}</span>
              </label>
            ))}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'row', gap: '10px', justifyContent: 'flex-end', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <button
              type="button"
              className="premium-btn premium-btn-secondary"
              onClick={() => setWindowModalOpen(false)}
            >Cancel</button>
            <button
              type="button"
              className="premium-btn premium-btn-primary"
              onClick={handleWindowSave}
              disabled={windowSubmitting || !!(!windowForm.starts_at || !windowForm.ends_at || new Date(windowForm.ends_at) <= new Date(windowForm.starts_at))}
            >
              {windowSubmitting ? 'Saving…' : editingWindow ? 'Update Window' : 'Open Window'}
            </button>
          </div>

        </div>
      </PremiumModal>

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

      {/* Elective Subject Roster Modal */}
      <PremiumModal
        isOpen={rosterModalOpen}
        onClose={() => setRosterModalOpen(false)}
        title={`Elective Roster: ${rosterSubject?.name || ''}`}
        footer={
          <div className="u-flex-center-between u-w-full">
            <div className="u-text-sm u-text-muted">
              Enrolled: <strong className="u-text-purple-300">{rosterList.filter(item => item.is_enrolled).length}</strong> of {rosterList.length} students
            </div>
            <div className="u-flex-row u-gap-2">
              <PremiumButton variant="ghost" onClick={() => setRosterModalOpen(false)}>Cancel</PremiumButton>
              <PremiumButton loading={isSavingRoster} onClick={() => saveSubjectRoster()} variant="primary">Save Roster</PremiumButton>
            </div>
          </div>
        }
      >
        <div className="academics-form-stack">
          <div className="u-bg-slate-800/60 u-p-3 u-rounded-lg u-border u-border-purple-500/30 u-mb-2">
            <p className="u-text-sm u-text-slate-300">
              Select which students in <strong className="u-text-white">{rosterForm?.name}</strong> take <strong className="u-text-purple-300">{rosterSubject?.name} ({rosterSubject?.code})</strong>.
              Only checked students will receive grading entries or report cards for this subject.
            </p>
          </div>

          <div className="u-flex-center-between u-gap-2 u-mb-2">
            <div className="academics-search-box u-flex-1">
              <Search className="search-icon" size={16} />
              <input
                type="text"
                placeholder="Search student by name or ID..."
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
              />
            </div>
            <div className="u-flex-row u-gap-2">
              <button type="button" className="action-icon-btn glass" onClick={() => toggleSelectAllRoster(true)}>Select All</button>
              <button type="button" className="action-icon-btn glass" onClick={() => toggleSelectAllRoster(false)}>Select None</button>
            </div>
          </div>

          {isLoadingRoster ? (
            <div className="u-py-8 u-text-center u-text-muted">Loading class roster...</div>
          ) : rosterList.length === 0 ? (
            <div className="u-py-8 u-text-center u-text-muted">No active students found in this class.</div>
          ) : (
            <div className="roster-checklist-container">
              {rosterList
                .filter(item =>
                  !rosterSearch ||
                  item.student_name.toLowerCase().includes(rosterSearch.toLowerCase()) ||
                  item.admission_number.toLowerCase().includes(rosterSearch.toLowerCase())
                )
                .map(item => (
                  <label key={item.student_id} className={`roster-student-item ${item.is_enrolled ? 'enrolled' : ''}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(item.is_enrolled)}
                      onChange={() => toggleRosterStudent(item.student_id)}
                      className="roster-checkbox"
                    />
                    <div className="roster-student-info">
                      <span className="student-name">{item.student_name}</span>
                      <span className="student-adm">{item.admission_number || `ID: ${item.student_id}`}</span>
                    </div>
                    {item.is_enrolled && <span className="roster-badge-check">Enrolled</span>}
                  </label>
                ))}
            </div>
          )}
        </div>
      </PremiumModal>
    </div>
  );
}
