import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiGet, apiPost } from '../../api/auth/client';
import {
  generateCalendarDays,
  getSubjectMatrix, bulkAssignSubjects, cloneFormCurriculum,
  ensureNextAcademicYearForThirdTerm,
  getGradingWindows, createGradingWindow, updateGradingWindow, deleteGradingWindow,
  createYear, updateYear,
  createTerm, updateTerm,
  createDepartment, updateDepartment, deleteDepartment,
  createForm, updateForm, deleteForm,
  createSubject, updateSubject,
} from '../../api/admin/academics';
import { getCalendarDays, updateCalendarDay } from '../../api/admin/attendance';
import { deleteEnrollment } from '../../api/admin/people';

import useTenantStore from '../../store/tenantStore';
import useAcademicStore from '../../store/academicStore';
import { useAuthStore } from '../../store/authStore';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';

import GlassCard from '../../components/Common/GlassCard';
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer';
import InstitutionalFocusBar from '../../components/Admin/InstitutionalFocusBar';
import AuditBlockerModal from '../../components/Admin/AuditBlockerModal';

// Sub-modules
import useAcademicsData from './Academics/hooks/useAcademicsData';
import {
  getWindowFormDefaults, exportEnrollmentsCsv,
  buildStudentProfileFromEnrollment
} from './Academics/utils/academicsUtils';

// Layout components
import AcademicsSidebar from './Academics/components/AcademicsSidebar';
import AcademicsHeader from './Academics/components/AcademicsHeader';

// Modal components
import YearModal from './Academics/components/YearModal';
import TermModal from './Academics/components/TermModal';
import DepartmentModal from './Academics/components/DepartmentModal';
import ClassModal from './Academics/components/ClassModal';
import SubjectModal from './Academics/components/SubjectModal';
import BulkCurriculumModal from './Academics/components/BulkCurriculumModal';
import GradingWindowModal from './Academics/components/GradingWindowModal';
import TermCalendarModal from './Academics/components/TermCalendarModal';
import SubjectRosterModal from './Academics/components/SubjectRosterModal';

// View components
import SessionsView from './Academics/views/SessionsView';
import TermDashboardView from './Academics/views/TermDashboardView';
import DepartmentsView from './Academics/views/DepartmentsView';
import DepartmentDetailView from './Academics/views/DepartmentDetailView';
import ClassDetailView from './Academics/views/ClassDetailView';
import SubjectDetailView from './Academics/views/SubjectDetailView';

import './AcademicsManager.css';

export default function AcademicsManager() {
  const { isAuthenticated, bootstrapAuth, user } = useAuthStore();
  const isSuperOrAdmin = user?.role === 'SUPERADMIN' || user?.role === 'ADMIN';
  const hasPerm = (perm) => user?.permissions?.includes(perm) || false;
  const canManageAcademics = isSuperOrAdmin || hasPerm('academics.manage_academics');
  const canManageCalendar = canManageAcademics || hasPerm('academics.manage_academic_calendar');
  const canManageCurriculum = canManageAcademics || hasPerm('academics.manage_curriculum');
  const canDeleteAcademics = user?.role === 'ADMIN' || canManageAcademics || hasPerm('academics.manage_curriculum');

  const { schoolId } = useTenantStore();
  const { focusYearId, focusTermId, hydrateFocus } = useAcademicStore();
  const { notify, confirm } = usePremiumNotification();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Core data hook ────────────────────────────────────────────────────────
  const { data, loading, error: dataError, fetchAll } = useAcademicsData();

  // ── Tab / selection state ─────────────────────────────────────────────────
  const getInitialTab = () => {
    const requested = searchParams.get('tab');
    if (requested === 'years' && canManageCalendar) return 'years';
    if (requested === 'depts' && canManageCurriculum) return 'depts';
    if (canManageCalendar) return 'years';
    if (canManageCurriculum) return 'depts';
    return 'none';
  };
  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [viewMode, setViewMode] = useState('list');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedYearId, setSelectedYearId] = useState(null);
  const [selectedTermId, setSelectedTermId] = useState(null);
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [selectedFormId, setSelectedFormId] = useState(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);

  // ── Modal / form state ────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Grading windows
  const [gradingWindows, setGradingWindows] = useState([]);
  const [gradingWindowsLoading, setGradingWindowsLoading] = useState(false);
  const [windowModalOpen, setWindowModalOpen] = useState(false);
  const [editingWindow, setEditingWindow] = useState(null);
  const [windowForm, setWindowForm] = useState(getWindowFormDefaults());
  const [windowSubmitting, setWindowSubmitting] = useState(false);

  // Calendar
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarDays, setCalendarDays] = useState([]);
  const [calendarChanges, setCalendarChanges] = useState({});
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [bulkStatus, setBulkStatus] = useState('HOLIDAY');

  // Bulk curriculum
  const [matrixSnapshot, setMatrixSnapshot] = useState(null);
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState([]);
  const [cloneFromFormId, setCloneFromFormId] = useState('');
  const [cloneToFormId, setCloneToFormId] = useState('');

  // Audit
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditBlockers, setAuditBlockers] = useState(null);
  const [auditType, setAuditType] = useState('Year');

  // Misc
  const [ensuringNextYear, setEnsuringNextYear] = useState(false);

  // Student roster modal
  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [rosterSubject, setRosterSubject] = useState(null);
  const [rosterForm, setRosterForm] = useState(null);
  const [rosterList, setRosterList] = useState([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [isLoadingRoster, setIsLoadingRoster] = useState(false);
  const [isSavingRoster, setIsSavingRoster] = useState(false);

  // Profile drawer
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [profileDrawerPerson, setProfileDrawerPerson] = useState(null);

  // Search & sort (enrollment table)
  const [searchTerm, setSearchTerm] = useState('');
  const [recentSearchInput, setRecentSearchInput] = useState('');
  const [recentSortKey, setRecentSortKey] = useState('student');
  const [recentSortDir, setRecentSortDir] = useState('asc');
  const [recentPage, setRecentPage] = useState(1);
  const recentPageSize = 10;

  // ── Helpers ───────────────────────────────────────────────────────────────
  const resetSelections = (tab) => {
    if (tab === 'years') {
      setSelectedYearId(null);
      setSelectedTermId(null);
    } else {
      setSelectedDeptId(null);
      setSelectedFormId(null);
      setSelectedSubjectId(null);
    }
  };

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    let tab = searchParams.get('tab');
    if (tab === 'forms' || tab === 'subjects') tab = 'depts';
    if (tab && tab !== activeTab) setActiveTab(tab);
  }, [searchParams]);

  useEffect(() => {
    if (schoolId || isAuthenticated) {
      hydrateFocus();
      fetchAll();
    }
  }, [schoolId, isAuthenticated, focusYearId, focusTermId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try { await apiGet('/csrf/seed/'); } catch (_) {}
    })();
  }, [isAuthenticated]);

  useEffect(() => {
    setRecentPage(1);
  }, [selectedFormId, recentSortKey, recentSortDir]);

  useEffect(() => {
    if (selectedTermId) {
      fetchGradingWindows(selectedTermId);
    } else {
      setGradingWindows([]);
    }
  }, [selectedTermId]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleEdit = (item, type) => {
    setError(null);
    setEditingItem(item);
    setModalOpen(type);
  };

  const handleSubmit = async (e, type) => {
    if (submitting) return;
    e.preventDefault();

    setSubmitting(true);
    setError(null);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    if (formData.has('is_active')) {
      payload.is_active = !!formData.get('is_active');
    } else if (!editingItem) {
      payload.is_active = false;
    }

    ['head_of_department', 'department', 'next_form', 'year', 'starts_on', 'ends_on', 'ended_at', 'starts_at'].forEach(field => {
      if (payload[field] === '') payload[field] = null;
    });

    if (type === 'term') {
      try {
        const s = payload.starts_on ? new Date(payload.starts_on) : null;
        const en = payload.ends_on ? new Date(payload.ends_on) : null;
        const ended = payload.ended_at ? new Date(payload.ended_at) : null;
        if (s && en && s >= en) { setError('Start Date must be strictly before End Date.'); setSubmitting(false); return; }
        if (ended && s && ended < s) { setError('Ended At cannot be before the Start Date.'); setSubmitting(false); return; }
        if (ended && en && ended < en) { setError('Ended At cannot be before the End Date.'); setSubmitting(false); return; }
        const yearId = payload.year || editingItem?.year || selectedYearId;
        if (yearId) {
          const yearObj = data.years.find(y => String(y.id) === String(yearId));
          if (yearObj) {
            if (s && yearObj.starts_at && s < new Date(yearObj.starts_at)) { setError(`Term start cannot be before the academic year starts (${yearObj.starts_at}).`); setSubmitting(false); return; }
            if (en && yearObj.ended_at && en > new Date(yearObj.ended_at)) { setError(`Term end cannot be after the academic year ends (${yearObj.ended_at}).`); setSubmitting(false); return; }
          }
        }
      } catch (_) {}
    }

    if (type === 'subject' && payload.code) {
      const deptId = payload.department || selectedDeptId;
      if (deptId) {
        const deptObj = data.depts.find(d => String(d.id) === String(deptId));
        if (deptObj) {
          const words = deptObj.name.trim().split(/\s+/);
          let initials = words.length === 1
            ? (deptObj.name.length <= 4 ? deptObj.name.toUpperCase() : deptObj.name.substring(0, 3).toUpperCase())
            : words.map(w => w[0]).join('').toUpperCase();
          const suffix = `-${initials}`;
          let currentCode = payload.code.trim().toUpperCase();
          if (!currentCode.endsWith(suffix)) currentCode = `${currentCode}${suffix}`;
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
      if (editingItem) {
        if (type === 'year') await updateYear(editingItem.id, payload);
        if (type === 'term') await updateTerm(editingItem.id, payload);
        if (type === 'dept') await updateDepartment(editingItem.id, payload);
        if (type === 'form') await updateForm(editingItem.id, payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.elements.forms.selectedOptions).map(opt => opt.value);
          await updateSubject(editingItem.id, payload);
        }
      } else {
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
      if (bootstrapAuth) await bootstrapAuth();
    } catch (err) {
      const errorData = err?.response?.data;
      const errorMsg = errorData?.detail || errorData?.name?.[0] || errorData?.code?.[0] ||
        (typeof errorData === 'string' ? errorData : null) || err.message ||
        `Failed to ${editingItem ? 'update' : 'create'} ${type}`;
      setError(errorMsg);
      notify(errorMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDept = async (dept) => {
    const ok = await confirm('Delete Department', `Are you sure you want to delete ${dept.name}? This action cannot be undone.`, { confirmText: 'Yes, Delete', variant: 'danger' });
    if (!ok) return;
    setSubmitting(true);
    try {
      await deleteDepartment(dept.id);
      notify('Department deleted successfully.', 'success');
      setSelectedDeptId(null);
      await fetchAll();
    } catch (err) {
      notify(err.message || 'Failed to delete department.', 'error');
    } finally { setSubmitting(false); }
  };

  const handleDeleteForm = async (form) => {
    const ok = await confirm('Delete Class', `Are you sure you want to delete ${form.name}? This action cannot be undone.`, { confirmText: 'Yes, Delete', variant: 'danger' });
    if (!ok) return;
    setSubmitting(true);
    try {
      await deleteForm(form.id);
      notify('Class deleted successfully.', 'success');
      setSelectedFormId(null);
      await fetchAll();
    } catch (err) {
      notify(err.message || 'Failed to delete class.', 'error');
    } finally { setSubmitting(false); }
  };

  const handleRemoveEnrollment = async (enrollment) => {
    const ok = await confirm('Remove Enrollment', `Remove ${enrollment.student_name || 'this student'} from this class enrollment list? This action cannot be undone.`, { confirmText: 'Remove', variant: 'danger' });
    if (!ok) return;
    setSubmitting(true);
    try {
      await deleteEnrollment(enrollment.id);
      notify('Enrollment removed successfully.', 'success');
      await fetchAll();
    } catch (err) {
      notify(err.message || 'Failed to remove enrollment.', 'error');
    } finally { setSubmitting(false); }
  };

  const openEnrollmentProfile = (enrollment) => {
    setProfileDrawerPerson(buildStudentProfileFromEnrollment(enrollment));
    setProfileDrawerOpen(true);
  };

  const handleRecentSort = (key) => {
    if (recentSortKey === key) {
      setRecentSortDir(dir => dir === 'asc' ? 'desc' : 'asc');
    } else {
      setRecentSortKey(key);
      setRecentSortDir(key === 'date_enrolled' ? 'desc' : 'asc');
    }
  };

  const handleEnsureNextAcademicYear = async () => {
    setEnsuringNextYear(true);
    try {
      const res = await ensureNextAcademicYearForThirdTerm();
      notify(res?.created ? (res?.detail || 'Next Academic Year created.') : (res?.detail || 'Next Academic Year already exists.'), 'success');
      await fetchAll();
    } catch (err) {
      notify(err?.response?.data?.detail || err.message || 'Failed to ensure next academic year.', 'error');
    } finally { setEnsuringNextYear(false); }
  };

  const handleGenerateCalendar = async (termId) => {
    const term = data.terms.find(t => t.id === termId);
    if (!term) { notify('Term not found.', 'error'); return; }
    if (!term.starts_on || !term.ends_on) {
      const ok = await confirm('Missing Dates', 'This term does not have start and/or end dates set. Set them now?', { confirmText: 'Open Editor' });
      if (ok) handleEdit(term, 'term');
      return;
    }
    const ok = await confirm('Generate Calendar', 'Generate operational calendar days for this term? (Weekends will be skipped)', { confirmText: 'Generate Days' });
    if (!ok) return;
    setSubmitting(true);
    try {
      const res = await generateCalendarDays(termId);
      notify(res.detail || 'Calendar days generated successfully.', 'success');
      fetchAll();
    } catch (err) {
      setError(err.message || 'Failed to generate calendar days.');
    } finally { setSubmitting(false); }
  };

  const openAddModal = (type) => {
    setError(null);
    setEditingItem(null);
    setModalOpen(type);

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
          setError(err.response?.data?.detail || err.message || 'Failed to load curriculum matrix');
        }
      })();
    }
  };

  const handleBulkCurriculumSave = async () => {
    const deptId = selectedDeptId;
    if (!deptId) return;
    setSubmitting(true);
    try {
      const snapshot = matrixSnapshot;
      const subjects = snapshot?.subjects || [];
      const forms = snapshot?.forms || data.forms.filter(f => f.department === deptId);
      const formIdsInDept = (forms || []).map(f => f.id);
      if (!Array.isArray(subjects) || subjects.length === 0) throw new Error('No subjects loaded for this department.');
      const matrix = {};
      for (const s of subjects) {
        matrix[s.id] = selectedCurriculumIds.includes(s.id) ? formIdsInDept : [];
      }
      const res = await bulkAssignSubjects(deptId, matrix);
      notify(res?.detail || 'Curriculum matrix updated successfully.', 'success');
      setModalOpen(null);
      await fetchAll();
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Failed to sync curriculum changes.';
      notify(msg, 'error');
      setError(msg);
    } finally { setSubmitting(false); }
  };

  const handleCurriculumClone = async () => {
    try {
      if (!selectedDeptId || !cloneFromFormId || !cloneToFormId) { notify('Select both From and To forms.', 'warning'); return; }
      const res = await cloneFormCurriculum(selectedDeptId, cloneFromFormId, cloneToFormId);
      notify(res?.detail || 'Curriculum cloned successfully.', 'success');
      const fresh = await getSubjectMatrix(selectedDeptId);
      setMatrixSnapshot(fresh);
      const subjectRows = fresh?.subjects || [];
      const formsInDept = fresh?.forms || [];
      const formIdsInDept = new Set(formsInDept.map(ff => String(ff.id)));
      const selected = subjectRows
        .filter(sr => { const assigned = (sr.assigned_form_ids || []).map(String); return assigned.length > 0 && assigned.every(fid => formIdsInDept.has(fid)); })
        .map(sr => sr.id);
      setSelectedCurriculumIds(selected);
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Failed to clone curriculum.';
      notify(msg, 'error');
      setError(msg);
    }
  };

  const fetchGradingWindows = async (termId) => {
    if (!termId) return;
    setGradingWindowsLoading(true);
    try {
      const res = await getGradingWindows(termId);
      setGradingWindows(res?.results || (Array.isArray(res) ? res : []));
    } catch (err) {
      console.error('Failed to load grading windows:', err);
    } finally { setGradingWindowsLoading(false); }
  };

  const handleWindowSave = async () => {
    if (!windowForm.name || !windowForm.starts_at || !windowForm.ends_at) {
      notify({ type: 'error', message: 'Name, start and end date/time are required.' });
      return;
    }
    setWindowSubmitting(true);
    try {
      const payload = { ...windowForm, term: selectedTermId, starts_at: new Date(windowForm.starts_at).toISOString(), ends_at: new Date(windowForm.ends_at).toISOString() };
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
      notify({ type: 'error', message: err?.response?.data?.detail || err?.message || 'Failed to save grading window.' });
    } finally { setWindowSubmitting(false); }
  };

  const openCalendarModal = async (termId) => {
    setCalendarModalOpen(true);
    setCalendarLoading(true);
    try {
      const res = await getCalendarDays(termId);
      let items = [];
      if (!res) items = [];
      else if (Array.isArray(res)) items = res;
      else if (res.results && Array.isArray(res.results)) items = res.results;
      else if (res.data && Array.isArray(res.data)) items = res.data;
      else items = Object.values(res).find(v => Array.isArray(v)) || [];

      const normalized = (items || []).filter(d => {
        if (!d || d.term === undefined || d.term === null) return false;
        if (typeof d.term === 'number') return Number(d.term) === Number(termId);
        if (typeof d.term === 'string') return d.term === String(termId);
        if (typeof d.term === 'object' && d.term.id !== undefined) return Number(d.term.id) === Number(termId);
        return false;
      });
      setCalendarDays(normalized.length > 0 ? normalized : items);
      setCalendarChanges({});
    } catch (err) {
      notify(err.message || 'Failed to load calendar days', 'error');
    } finally { setCalendarLoading(false); }
  };

  const closeCalendarModal = () => { setCalendarModalOpen(false); setCalendarDays([]); setCalendarChanges({}); };

  const handleCalendarFieldChange = (dayId, field, value) => {
    setCalendarDays(prev => prev.map(d => d.id === dayId ? { ...d, [field]: value } : d));
    setCalendarChanges(prev => ({ ...prev, [dayId]: { ...(prev[dayId] || {}), [field]: value } }));
  };

  const applyRangeToDays = () => {
    if (!rangeFrom || !rangeTo) { notify('Select both From and To dates for the range.', 'warning'); return; }
    const fromTs = new Date(rangeFrom).setHours(0, 0, 0, 0);
    const toTs = new Date(rangeTo).setHours(23, 59, 59, 999);
    if (isNaN(fromTs) || isNaN(toTs) || fromTs > toTs) { notify('Invalid date range: Start cannot be after End.', 'warning'); return; }
    let updated = 0;
    calendarDays.forEach(d => {
      const dayTs = new Date(d.date).setHours(12, 0, 0, 0);
      if (!isNaN(dayTs) && dayTs >= fromTs && dayTs <= toTs) {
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
    if (entries.length === 0) { closeCalendarModal(); return; }
    try {
      setCalendarLoading(true);
      for (const [dayId, payload] of entries) await updateCalendarDay(dayId, payload);
      notify('Calendar updates saved.', 'success');
      closeCalendarModal();
      fetchAll();
    } catch (err) {
      notify(err.message || 'Failed to save calendar changes', 'error');
    } finally { setCalendarLoading(false); }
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
    } finally { setIsLoadingRoster(false); }
  };

  const saveSubjectRoster = async () => {
    if (!rosterSubject || !rosterForm) return;
    setIsSavingRoster(true);
    try {
      const selectedStudentIds = rosterList.filter(item => item.is_enrolled).map(item => item.student_id);
      const res = await apiPost(`/academics/subjects/${rosterSubject.id}/roster/`, { form_id: rosterForm.id, student_ids: selectedStudentIds });
      notify(res.detail || 'Subject roster updated successfully.', 'success');
      setRosterModalOpen(false);
    } catch (err) {
      notify(err?.response?.data?.detail || err.message || 'Failed to save subject roster.', 'error');
    } finally { setIsSavingRoster(false); }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  // Determine which dept sub-view to render
  const renderDeptContent = () => {
    if (!selectedDeptId) {
      return (
        <DepartmentsView
          data={data}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          viewMode={viewMode}
          setViewMode={setViewMode}
          setSelectedDeptId={setSelectedDeptId}
          handleEdit={handleEdit}
          openAddModal={openAddModal}
        />
      );
    }

    if (selectedFormId) {
      return (
        <ClassDetailView
          data={data}
          selectedDeptId={selectedDeptId}
          selectedFormId={selectedFormId}
          setSelectedFormId={setSelectedFormId}
          setSelectedSubjectId={setSelectedSubjectId}
          focusYearId={focusYearId}
          handleEdit={handleEdit}
          handleDeleteForm={handleDeleteForm}
          openAddModal={openAddModal}
          openSubjectRosterModal={openSubjectRosterModal}
          openEnrollmentProfile={openEnrollmentProfile}
          handleEditEnrollment={openEnrollmentProfile}
          handleRemoveEnrollment={handleRemoveEnrollment}
          exportEnrollmentsCsv={exportEnrollmentsCsv}
          canDeleteAcademics={canDeleteAcademics}
          recentSearchInput={recentSearchInput}
          setRecentSearchInput={setRecentSearchInput}
          recentSortKey={recentSortKey}
          recentSortDir={recentSortDir}
          handleRecentSort={handleRecentSort}
          recentPage={recentPage}
          setRecentPage={setRecentPage}
          recentPageSize={recentPageSize}
        />
      );
    }

    if (selectedSubjectId) {
      return (
        <SubjectDetailView
          data={data}
          selectedSubjectId={selectedSubjectId}
          setSelectedSubjectId={setSelectedSubjectId}
          selectedDeptId={selectedDeptId}
          setSelectedFormId={setSelectedFormId}
          focusTermId={focusTermId}
          handleEdit={handleEdit}
        />
      );
    }

    return (
      <DepartmentDetailView
        data={data}
        selectedDeptId={selectedDeptId}
        setSelectedDeptId={setSelectedDeptId}
        setSelectedFormId={setSelectedFormId}
        setSelectedSubjectId={setSelectedSubjectId}
        viewMode={viewMode}
        setViewMode={setViewMode}
        handleEdit={handleEdit}
        handleDeleteDept={handleDeleteDept}
        openAddModal={openAddModal}
        canDeleteAcademics={canDeleteAcademics}
      />
    );
  };

  return (
    <div className="admin-container admin-section academics-manager-container">
      {profileDrawerOpen && profileDrawerPerson && (
        <PersonDetailDrawer
          person={profileDrawerPerson}
          role="STUDENT"
          onClose={() => { setProfileDrawerOpen(false); setProfileDrawerPerson(null); }}
          onUpdateSuccess={() => fetchAll()}
        />
      )}

      <InstitutionalFocusBar />

      <GlassCard hover={false} className="admin-glass-reduced academics-layout-canvas" style={{ minHeight: '750px', padding: '0' }}>
        <AcademicsSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          canManageCalendar={canManageCalendar}
          canManageCurriculum={canManageCurriculum}
          resetSelections={resetSelections}
        />

        <main className="academics-content-area">
          <AcademicsHeader
            activeTab={activeTab}
            selectedDeptId={selectedDeptId}
            selectedFormId={selectedFormId}
            selectedSubjectId={selectedSubjectId}
            selectedYearId={selectedYearId}
            data={data}
            setSelectedDeptId={setSelectedDeptId}
            setSelectedFormId={setSelectedFormId}
            setSelectedSubjectId={setSelectedSubjectId}
            openAddModal={openAddModal}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
          />

          {loading ? (
            <div className="admin-skeleton admin-full-skeleton u-flex-center u-text-text-muted">
              Synchronizing Governance Data...
            </div>
          ) : (
            <div className="tab-content-transition">
              {activeTab === 'years' && (
                selectedYearId ? (
                  <TermDashboardView
                    data={data}
                    selectedYearId={selectedYearId}
                    selectedTermId={selectedTermId}
                    setSelectedYearId={setSelectedYearId}
                    setSelectedTermId={setSelectedTermId}
                    focusTermId={focusTermId}
                    handleEdit={handleEdit}
                    handleGenerateCalendar={handleGenerateCalendar}
                    openCalendarModal={openCalendarModal}
                    gradingWindows={gradingWindows}
                    gradingWindowsLoading={gradingWindowsLoading}
                    setWindowModalOpen={setWindowModalOpen}
                    setEditingWindow={setEditingWindow}
                    setWindowForm={setWindowForm}
                    getWindowFormDefaults={getWindowFormDefaults}
                    deleteGradingWindow={deleteGradingWindow}
                    confirm={confirm}
                    notify={notify}
                    submitting={submitting}
                  />
                ) : (
                  <SessionsView
                    data={data}
                    focusTermId={focusTermId}
                    selectedYearId={selectedYearId}
                    setSelectedYearId={setSelectedYearId}
                    setSelectedTermId={setSelectedTermId}
                    handleEnsureNextAcademicYear={handleEnsureNextAcademicYear}
                    ensuringNextYear={ensuringNextYear}
                    handleEdit={handleEdit}
                    openAddModal={openAddModal}
                  />
                )
              )}

              {activeTab === 'depts' && renderDeptContent()}
            </div>
          )}
        </main>
      </GlassCard>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      <YearModal
        isOpen={modalOpen === 'year'}
        onClose={() => { setModalOpen(null); setError(null); }}
        editingItem={editingItem}
        submitting={submitting}
        error={error}
        onSubmit={handleSubmit}
      />
      <TermModal
        isOpen={modalOpen === 'term'}
        onClose={() => { setModalOpen(null); setError(null); }}
        editingItem={editingItem}
        submitting={submitting}
        error={error}
        data={data}
        selectedYearId={selectedYearId}
        onSubmit={handleSubmit}
      />
      <DepartmentModal
        isOpen={modalOpen === 'dept'}
        onClose={() => { setModalOpen(null); setError(null); }}
        editingItem={editingItem}
        submitting={submitting}
        error={error}
        data={data}
        onSubmit={handleSubmit}
      />
      <ClassModal
        isOpen={modalOpen === 'form'}
        onClose={() => { setModalOpen(null); setError(null); }}
        editingItem={editingItem}
        submitting={submitting}
        error={error}
        data={data}
        selectedDeptId={selectedDeptId}
        onSubmit={handleSubmit}
      />
      <SubjectModal
        isOpen={modalOpen === 'subject'}
        onClose={() => { setModalOpen(null); setError(null); }}
        editingItem={editingItem}
        submitting={submitting}
        error={error}
        data={data}
        selectedDeptId={selectedDeptId}
        onSubmit={handleSubmit}
      />
      <BulkCurriculumModal
        isOpen={modalOpen === 'class_curriculum'}
        onClose={() => setModalOpen(null)}
        submitting={submitting}
        error={error}
        data={data}
        selectedDeptId={selectedDeptId}
        matrixSnapshot={matrixSnapshot}
        selectedCurriculumIds={selectedCurriculumIds}
        setSelectedCurriculumIds={setSelectedCurriculumIds}
        cloneFromFormId={cloneFromFormId}
        setCloneFromFormId={setCloneFromFormId}
        cloneToFormId={cloneToFormId}
        setCloneToFormId={setCloneToFormId}
        onSave={handleBulkCurriculumSave}
        onClone={handleCurriculumClone}
      />
      <GradingWindowModal
        isOpen={windowModalOpen}
        onClose={() => setWindowModalOpen(false)}
        editingWindow={editingWindow}
        windowForm={windowForm}
        setWindowForm={setWindowForm}
        windowSubmitting={windowSubmitting}
        onSave={handleWindowSave}
      />
      <TermCalendarModal
        isOpen={calendarModalOpen}
        onClose={closeCalendarModal}
        calendarLoading={calendarLoading}
        calendarDays={calendarDays}
        calendarChanges={calendarChanges}
        rangeFrom={rangeFrom}
        setRangeFrom={setRangeFrom}
        rangeTo={rangeTo}
        setRangeTo={setRangeTo}
        bulkStatus={bulkStatus}
        setBulkStatus={setBulkStatus}
        onApplyRange={applyRangeToDays}
        onFieldChange={handleCalendarFieldChange}
        onSave={saveCalendarChanges}
      />
      <SubjectRosterModal
        isOpen={rosterModalOpen}
        onClose={() => setRosterModalOpen(false)}
        rosterSubject={rosterSubject}
        rosterForm={rosterForm}
        rosterList={rosterList}
        rosterSearch={rosterSearch}
        setRosterSearch={setRosterSearch}
        isLoadingRoster={isLoadingRoster}
        isSavingRoster={isSavingRoster}
        onToggleStudent={(studentId) => setRosterList(prev => prev.map(item => item.student_id === studentId ? { ...item, is_enrolled: !item.is_enrolled } : item))}
        onToggleAll={(selectAll) => setRosterList(prev => prev.map(item => ({ ...item, is_enrolled: selectAll })))}
        onSave={saveSubjectRoster}
      />
      <AuditBlockerModal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        blockers={auditBlockers}
        type={auditType}
      />
    </div>
  );
}
