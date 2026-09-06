import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, UserPlus, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { getPendingUsers, approveUser, approveAllUsers, getStudents, getStaff, getSubjectAssignments } from '../../api/admin/people';
import { getDepartments, getForms } from '../../api/admin/academics';

import RegistrationModal from '../../components/Admin/RegistrationModal';
import BatchOnboardingModal from '../../components/Admin/BatchOnboardingModal';
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer';
import Pagination from '../../components/Common/Pagination';
import GenesisLoader from '../../components/Common/GenesisLoader';
import GovernanceLock from '../../components/Admin/GovernanceLock';
import './PeopleManager.css';
import './AdminCommon.css';


export default function PeopleManager() {
  const { user, roadmap, bootstrapAuth } = useAuthStore();
  const permissions = user?.permissions || [];
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const hasPerm = (key) => isSuperOrAdmin || permissions.includes(key);

  const canManageStudent = isSuperOrAdmin || hasPerm('students.manage_admissions_records') || hasPerm('students.manage_student_records') || hasPerm('accounts.manage_admissions');
  const canManageStaff = isSuperOrAdmin || hasPerm('staff.manage_staff') || hasPerm('staff.manage_staff_records');

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) return tabParam;
    if (!canManageStudent && canManageStaff) return 'staff';
    if (!canManageStaff && canManageStudent) return 'students';
    return 'approvals';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState(null);

  const [pending, setPending] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);

  const [departments, setDepartments] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedForm, setSelectedForm] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedSpecialization, setSelectedSpecialization] = useState('all');
  const [selectedIsClassTeacher, setSelectedIsClassTeacher] = useState('all');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedStaffCategory, setSelectedStaffCategory] = useState('all'); // 'all' | 'TEACHING' | 'NON_TEACHING'
  const [subjectAssignments, setSubjectAssignments] = useState([]);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const isArchitectureReady = roadmap?.structural_ready && roadmap?.curriculum_ready;

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) setActiveTab(tab);
    if (searchParams.get('batch') === 'true') setIsBatchModalOpen(true);
  }, [searchParams]);

  useEffect(() => {
    if (!searchParams.get('tab')) {
      if (!canManageStudent && canManageStaff && activeTab !== 'staff') {
        setActiveTab('staff');
      } else if (!canManageStaff && canManageStudent && activeTab !== 'students') {
        setActiveTab('students');
      }
    }
  }, [canManageStudent, canManageStaff, searchParams]);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedDept, selectedForm, selectedSubject, selectedStatus, selectedGender, selectedSpecialization, selectedRole, selectedIsClassTeacher, activeTab]);


  const fetchData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      if (departments.length === 0 || forms.length === 0) {
        const [deptRes, formRes] = await Promise.all([getDepartments(), getForms()]);
        setDepartments(deptRes?.results || (Array.isArray(deptRes) ? deptRes : []));
        setForms(formRes?.results || (Array.isArray(formRes) ? formRes : []));
      }

      if (activeTab === 'approvals') {
        const res = await getPendingUsers();
        setPending(res?.results || (Array.isArray(res) ? res : []));
      }
      if (activeTab === 'students') {
        const res = await getStudents();
        setStudents(res?.results || (Array.isArray(res) ? res : []));
      }
      if (activeTab === 'staff') {
        const [res, assignments] = await Promise.all([getStaff(), getSubjectAssignments()]);
        setStaff(res?.results || (Array.isArray(res) ? res : []));
        setSubjectAssignments(assignments?.results || (Array.isArray(assignments) ? assignments : []));
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  const handleApprove = async (uuid) => {
    try {
      await approveUser(uuid);
      setPending(pending.filter(u => u.uuid !== uuid));
    } catch (e) {
      console.error('Failed to approve user', e);
    }
  };

  const handleApproveAll = async () => {
    if (pending.length === 0 || approvingAll) return;
    setApprovingAll(true);
    try {
      await approveAllUsers();
      setPending([]);
    } catch (e) {
      console.error('Failed bulk approve, attempting individual fallback...', e);
      try {
        await Promise.all(pending.map(u => approveUser(u.uuid || u.id)));
        setPending([]);
      } catch (err) {
        console.error('Failed to approve all users', err);
      }
    } finally {
      setApprovingAll(false);
    }
  };

  const handleResync = async () => {
    setLoading(true);
    if (bootstrapAuth) await bootstrapAuth();
    await fetchData();
    setLoading(false);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedDept('all');
    setSelectedForm('all');
    setSelectedSubject('all');
    setSelectedStatus('all');
    setSelectedGender('all');
    setSelectedSpecialization('all');
    setSelectedIsClassTeacher('all');
    setSelectedRole('all');
    setSelectedStaffCategory('all');
  };

  const getFilteredData = () => {
    const q = searchQuery.toLowerCase();

    let baseData = [];
    if (activeTab === 'students') baseData = students;
    else if (activeTab === 'staff') baseData = staff;
    else return [];

    if (activeTab === 'staff') {
      const activeTermId = (() => {
        const active = (window.__ACADEMICS_ACTIVE_TERM__ || null);
        if (active && active.id != null) return active.id;
        return null;
      })();

      const activeTermAssignments = subjectAssignments.filter((assignment) => {
        if (!assignment || assignment.term == null) return false;
        if (activeTermId == null) return true;
        return String(assignment.term) === String(activeTermId);
      });

      const assignmentsByTeacher = activeTermAssignments.reduce((map, assignment) => {
        const teacherId = String(assignment.teacher);
        if (!map[teacherId]) map[teacherId] = [];
        map[teacherId].push(assignment);
        return map;
      }, {});

      baseData = baseData.map(item => {
        const teacherAssignments = assignmentsByTeacher[String(item.id)] || [];
        return {
          ...item,
          assigned_subject_ids: teacherAssignments.map(a => a.subject).filter(Boolean),
          assigned_subject_names: teacherAssignments.map(a => a.subject_name).filter(Boolean),
          assigned_subject_pairs: teacherAssignments
            .filter(a => a.subject_name || a.form_name)
            .map(a => ({
              subject: a.subject_name || 'Unknown subject',
              form: a.form_name || 'Unassigned class',
            })),
          assigned_forms: teacherAssignments
            .map(a => a.form)
            .filter(Boolean),
          assigned_form_names: Array.from(new Set(
            teacherAssignments
              .map(a => a.form_name)
              .filter(Boolean)
          )).join(', ')
        };
      });
    }

    return baseData.filter(item => {
      const nameMatch =
        `${item.user_first_name} ${item.user_last_name}`.toLowerCase().includes(q) ||
        item.user_email?.toLowerCase().includes(q) ||
        (item.admission_number || item.employee_id)?.toLowerCase().includes(q);

      if (!nameMatch) return false;

      if (selectedDept !== 'all' && String(item.department) !== String(selectedDept)) return false;

      if (selectedForm !== 'all') {
        if (activeTab === 'students' && String(item.form) !== String(selectedForm)) return false;
        if (activeTab === 'staff') {
          const assignedIds = item.assigned_forms || [];
          if (!assignedIds.map(String).includes(String(selectedForm))) return false;
        }
      }

      if (selectedSubject !== 'all' && activeTab === 'staff') {
        const assignedSubjectIds = item.assigned_subject_ids || [];
        const assignedSubjectNames = item.assigned_subject_names || [];
        const selectedSubjectStr = String(selectedSubject).toLowerCase();
        const matchesById = assignedSubjectIds.map(String).includes(String(selectedSubject));
        const matchesByName = assignedSubjectNames.some(name => String(name).toLowerCase() === selectedSubjectStr);
        if (!matchesById && !matchesByName) return false;
      }

      if (selectedStatus !== 'all') {
        const isActiveValue = selectedStatus === 'active';
        if (item.is_active !== isActiveValue) return false;
      }

      if (selectedGender !== 'all') {
        if (String(item.gender).toLowerCase() !== selectedGender) return false;
      }

      if (selectedSpecialization !== 'all' && activeTab === 'staff') {
        if (String(item.specialization).toLowerCase() !== selectedSpecialization) return false;
      }

      if (selectedIsClassTeacher !== 'all' && activeTab === 'staff') {
        const isClass = String(item.designation || '').toUpperCase() === 'CLASS_TEACHER' || (Array.isArray(item.assigned_forms) && item.assigned_forms.length > 0 && String(item.designation || '').toUpperCase() === 'CLASS_TEACHER');
        if (selectedIsClassTeacher === 'yes' && !isClass) return false;
        if (selectedIsClassTeacher === 'no' && isClass) return false;
      }

      if (selectedRole !== 'all' && activeTab === 'approvals') {
        if (String(item.role).toLowerCase() !== selectedRole) return false;
      }

      // Staff category sub-filter
      if (selectedStaffCategory !== 'all' && activeTab === 'staff') {
        if (String(item.staff_category || 'TEACHING') !== selectedStaffCategory) return false;
      }

      return true;
    });
  };

  const filteredData = getFilteredData();
  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const paginatedData = filteredData.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  const subjectOptions = activeTab === 'staff'
    ? Array.from(new Map(subjectAssignments
        .filter(a => a.subject || a.subject_name)
        .map(a => [String(a.subject) || a.subject_name, {
          value: a.subject || a.subject_name,
          label: a.subject_name || `Subject ${a.subject}`,
        }])
      ).values())
        .sort((a, b) => a.label.localeCompare(b.label))
    : [];

  const specializationOptions = Array.from(new Set(
    staff.map(item => item.specialization).filter(Boolean)
  )).sort();

  const sharedOverlays = (
    <>
      <RegistrationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchData}
        initialRole={activeTab === 'staff' || (!canManageStudent && canManageStaff) ? 'STAFF' : 'STUDENT'}
      />
      <BatchOnboardingModal
        isOpen={isBatchModalOpen}
        onClose={() => {
          setIsBatchModalOpen(false);
          if (searchParams.get('batch') === 'true') {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('batch');
            setSearchParams(nextParams);
          }
        }}
        onSuccess={fetchData}
        targetRole={activeTab === 'staff' || (!canManageStudent && canManageStaff) ? 'STAFF' : 'STUDENT'}
        departments={departments}
        forms={forms}
      />
      <PersonDetailDrawer
        person={selectedPerson}
        role={activeTab === 'students' ? 'STUDENT' : 'STAFF'}
        onClose={() => setSelectedPerson(null)}
        onUpdateSuccess={() => fetchData(true)}
      />
    </>
  );

  if (!roadmap?.structural_ready && !loading) {
    return (
      <div className="container-premium people-manager-lock-container">
        {sharedOverlays}
        <GovernanceLock 
          roadmap={roadmap} 
          onSetupClick={() => window.location.href = '/admin/academics'} 
          onResyncClick={handleResync} 
        />
      </div>
    );
  }

  return (
    <div className="container-premium people-hub-container">
      {sharedOverlays}

      <div className="admin-header">
        <div>
          <h1 className="admin-title">People & <span className="u-text-gradient-imperial">Accounts</span></h1>
          <p className="admin-subtitle">Manage students, staff, and account approvals.</p>
        </div>

        {isArchitectureReady ? (
          <div className="pm-header-actions">
            <PremiumButton variant="glass" size="md" onClick={() => setIsBatchModalOpen(true)}>
              <Users className="icon-sm u-mr-2" /> Batch Onboarding
            </PremiumButton>
            <PremiumButton variant="primary" size="md" onClick={() => setIsModalOpen(true)}>
              <UserPlus className="icon-sm u-mr-2" /> Add Student or Staff
            </PremiumButton>
          </div>
        ) : (
          <div className="governance-warning-badge">
            <ShieldAlert className="u-w-4 u-h-4 u-text-accent-gold" />
            <span className="u-text-xs u-font-bold u-text-accent-gold u-uppercase u-tracking-tighter">
              Registration Locked: {!roadmap?.structural_ready ? 'Define Classes' : 'Define Subjects'}
            </span>
          </div>
        )}
      </div>

      <GlassCard className="u-p-0" hover={false}>
        <div className="directory-tabs">
          <button
            className={`tab-trigger ${activeTab === 'approvals' ? 'active' : ''}`}
            onClick={() => { setActiveTab('approvals'); clearFilters(); }}
          >
            Pending Approvals ({activeTab === 'approvals' ? pending.length : '...'})
          </button>
          {canManageStudent && (
            <button
              className={`tab-trigger ${activeTab === 'students' ? 'active' : ''}`}
              onClick={() => { setActiveTab('students'); clearFilters(); }}
            >
              Students Directory
            </button>
          )}
          {canManageStaff && (
            <button
              className={`tab-trigger ${activeTab === 'staff' ? 'active' : ''}`}
              onClick={() => { setActiveTab('staff'); clearFilters(); }}
            >
              Staff Directory
            </button>
          )}
        </div>

        {activeTab !== 'approvals' && (
          <div className="directory-controls">
            {/* Search bar — full width */}
            <div className="search-input-wrapper">
              <Search className="search-icon-inside u-w-4 u-h-4" />
              <input
                type="text"
                placeholder={
                  activeTab === 'students'
                    ? 'Search students by name, ID or email...'
                    : 'Search staff by name, ID or email...'
                }
                className="search-input-premium"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Filter row — single flex-wrap row */}
            <div className="filter-group-premium">
              <select
                className="filter-select-premium"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
              >
                <option value="all">All Departments</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name || d.get_name_display}</option>
                ))}
              </select>

              <select
                className="filter-select-premium"
                value={selectedForm}
                onChange={(e) => setSelectedForm(e.target.value)}
              >
                <option value="all">All Classes</option>
                {forms.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>

              {activeTab === 'staff' && (
                <select
                  className="filter-select-premium"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                >
                  <option value="all">All Subjects</option>
                  {subjectOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              )}

              <select
                className="filter-select-premium"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

              <select
                className="filter-select-premium"
                value={selectedGender}
                onChange={(e) => setSelectedGender(e.target.value)}
              >
                <option value="all">All Genders</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>

              {activeTab === 'staff' && (
                <select
                  className="filter-select-premium"
                  value={selectedStaffCategory}
                  onChange={(e) => { setSelectedStaffCategory(e.target.value); }}
                >
                  <option value="all">All Staff</option>
                  <option value="TEACHING">Teaching Staff</option>
                  <option value="NON_TEACHING">Administrative Staff</option>
                </select>
              )}

              {activeTab === 'staff' && selectedStaffCategory !== 'NON_TEACHING' && (
                <select
                  className="filter-select-premium"
                  value={selectedSpecialization}
                  onChange={(e) => setSelectedSpecialization(e.target.value)}
                >
                  <option value="all">All Specializations</option>
                  {specializationOptions.map(val => (
                    <option key={val} value={val.toLowerCase()}>{val}</option>
                  ))}
                </select>
              )}

              {activeTab === 'staff' && selectedStaffCategory !== 'NON_TEACHING' && (
                <select
                  className="filter-select-premium"
                  value={selectedIsClassTeacher}
                  onChange={(e) => setSelectedIsClassTeacher(e.target.value)}
                >
                  <option value="all">All Teachers</option>
                  <option value="yes">Class Teachers</option>
                  <option value="no">Not Class Teachers</option>
                </select>
              )}

              <button
                className="filter-reset-button"
                type="button"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </div>
          </div>
        )}

        <div className="directory-content" style={{ position: 'relative', minHeight: '400px', maxWidth: '100%' }}>
          <GenesisLoader loading={loading} message={`Retrieving ${activeTab} metadata...`} />

          {loading ? (
            <div className="u-text-center u-text-text-muted u-py-8">Synchronizing with Genesis Core...</div>
          ) : activeTab === 'approvals' ? (
            <div className="approvals-list">
              {pending.length === 0 ? (
                <p className="u-text-center u-text-text-muted u-py-8">No pending approvals at the moment.</p>
              ) : (
                <>
                  <div className="approvals-header">
                    <div className="approvals-header-info">
                      <h4>Pending Access Requests ({pending.length})</h4>
                      <p>Review and grant portal access to awaiting personnel and students.</p>
                    </div>
                    <PremiumButton
                      variant="primary"
                      size="sm"
                      onClick={handleApproveAll}
                      disabled={approvingAll}
                    >
                      <CheckCircle2 className="icon-sm u-mr-2" />
                      {approvingAll ? 'Approving All...' : 'Approve All'}
                    </PremiumButton>
                  </div>
                  {pending.map(user => (
                    <div key={user.uuid || user.id} className="approval-card">
                      <div className="u-flex-1">
                        <div className="approval-user-info">
                          <div className="user-avatar-placeholder">
                            {user.first_name?.[0]}
                          </div>
                          <div>
                            <h4 className="u-font-semibold u-text-white">{user.first_name} {user.last_name}</h4>
                            <p className="u-text-xs u-text-text-muted">
                              {user.email} • Requested Role: <span className="role-badge">{user.role}</span>
                            </p>
                          </div>
                        </div>

                        {user.role === 'TEACHER' && (
                          <div className="approval-restrictions">
                            <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                              <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Governance Lockdown:
                            </p>
                            <ul className="restrictions-list">
                              <li>Cannot login to the portal or access assigned classes.</li>
                              <li>Restricted from recording attendance or academic marks.</li>
                              <li>No access to institutional reports or student rosters.</li>
                              <li>Cannot communicate with parents or students via the system.</li>
                              <li>Profile remains invisible in the institutional directory.</li>
                            </ul>
                          </div>
                        )}

                        {user.role === 'STUDENT' && (
                          <div className="approval-restrictions">
                            <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                              <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Enrollment Pending:
                            </p>
                            <ul className="restrictions-list">
                              <li>Portal access is disabled for this student.</li>
                              <li>Cannot view report cards or academic results.</li>
                              <li>Restricted from viewing financial ledger or paying fees.</li>
                              <li>Invisible to teachers in class lists and attendance registers.</li>
                              <li>Institutional identity remains 'Pending' in the registry.</li>
                            </ul>
                          </div>
                        )}
                      </div>

                      <PremiumButton onClick={() => handleApprove(user.uuid)} variant="glass" size="sm">
                        <CheckCircle2 className="icon-sm u-mr-2" /> Approve Access
                      </PremiumButton>
                    </div>
                  ))}
                </>
              )}
            </div>

          ) : activeTab === 'students' ? (
            <div className="table-scroll-container">
              {paginatedData.length === 0 ? (
                <div className="u-text-center u-text-text-muted u-py-8">
                  No students found matching your filters.
                </div>
              ) : (
                <>
                  <table className="directory-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Student ID</th>
                        <th>Email</th>
                        <th>Class</th>
                        <th>Dept.</th>
                        <th>Gender</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedData.map((row) => (
                        <tr key={row.id} onClick={() => setSelectedPerson(row)} style={{ cursor: 'pointer' }}>
                          <td data-label="Student">
                            <div className="u-text-white u-font-semibold">{row.user_first_name} {row.user_last_name}</div>
                          </td>
                          <td data-label="Student ID">{row.admission_number || '—'}</td>
                          <td data-label="Email">{row.user_email || '—'}</td>
                          <td data-label="Class">{row.form_name || 'Unassigned'}</td>
                          <td data-label="Dept.">{row.department_name || 'None'}</td>
                          <td data-label="Gender">{row.gender || '—'}</td>
                          <td data-label="Status">{row.is_active ? 'Active' : 'Inactive'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="u-mt-4">
                    <Pagination
                      currentPage={currentPage}
                      totalItems={filteredData.length}
                      itemsPerPage={itemsPerPage}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                </>
              )}
            </div>

          ) : (
            <div className="table-scroll-container">
              {paginatedData.length === 0 ? (
                <div className="u-text-center u-text-text-muted u-py-8">
                  No staff found matching your filters.
                </div>
              ) : selectedStaffCategory === 'NON_TEACHING' ? (
                /* ── Administrative / Non-Teaching Staff Table ── */
                <>
                  <table className="directory-table">
                    <thead>
                      <tr>
                        <th>Staff Member</th>
                        <th>Employee ID</th>
                        <th>Department</th>
                        <th>Designation</th>
                        <th>Staff Category</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedData.map((row) => (
                        <tr key={row.id} onClick={() => setSelectedPerson(row)} style={{ cursor: 'pointer' }}>
                          <td data-label="Staff Member">
                            <div className="u-text-white u-font-semibold">{row.user_first_name} {row.user_last_name}</div>
                            <div className="u-text-xs u-text-text-muted">{row.user_email || '—'}</div>
                          </td>
                          <td data-label="Employee ID">
                            <span className="staff-id-mono">{row.employee_id || '—'}</span>
                          </td>
                          <td data-label="Department">{row.department_name || 'Unassigned'}</td>
                          <td data-label="Designation">
                            {row.designation_display || row.designation || '—'}
                          </td>
                          <td data-label="Category">
                            <span className="staff-cat-badge staff-cat-badge--admin">
                              Administrative
                            </span>
                          </td>
                          <td data-label="Status">
                            <span className={`staff-status-dot ${row.is_active ? 'staff-status-dot--active' : 'staff-status-dot--inactive'}`}>
                              {row.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="u-mt-4">
                    <Pagination
                      currentPage={currentPage}
                      totalItems={filteredData.length}
                      itemsPerPage={itemsPerPage}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                </>
              ) : selectedStaffCategory === 'TEACHING' ? (
                /* ── Teaching Staff Table ── */
                <>
                  <table className="directory-table">
                    <thead>
                      <tr>
                        <th>Staff</th>
                        <th>Employee ID</th>
                        <th>Subjects Assigned</th>
                        <th>Dept.</th>
                        <th>Class Teacher</th>
                        <th>Assigned Class</th>
                        <th>Specialization</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedData.map((row) => (
                        <tr key={row.id} onClick={() => setSelectedPerson(row)} style={{ cursor: 'pointer' }}>
                          <td data-label="Staff">
                            <div className="u-text-white u-font-semibold">{row.user_first_name} {row.user_last_name}</div>
                          </td>
                          <td data-label="Employee ID">{row.employee_id || '—'}</td>
                          <td data-label="Subjects">
                            {row.assigned_subject_pairs && row.assigned_subject_pairs.length > 0 ? (
                              <div className="subject-pill-container">
                                {row.assigned_subject_pairs.map((item, index) => (
                                  <span key={`${row.id}-subject-${index}`} className="subject-pill subject-pill--compact">
                                    {item.subject} · {item.form}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="subject-pill subject-pill--empty">No subjects assigned</span>
                            )}
                          </td>
                          <td data-label="Dept.">{row.department_name || 'None'}</td>
                          <td data-label="Class Teacher">
                            {(() => {
                              const isClass = String(row.designation || '').toUpperCase() === 'CLASS_TEACHER' || (Array.isArray(row.assigned_forms) && row.assigned_forms.length > 0 && String(row.designation || '').toUpperCase() === 'CLASS_TEACHER');
                              return (
                                <div>
                                  <div>{isClass ? 'Yes' : 'No'}</div>
                                  {isClass && (
                                    <div className="class-teacher-hint" title={row.assigned_form_names || ''}>{row.assigned_form_names || ''}</div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td data-label="Assigned Class">{row.assigned_form_names || 'Unassigned'}</td>
                          <td data-label="Specialization">{row.specialization || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="u-mt-4">
                    <Pagination
                      currentPage={currentPage}
                      totalItems={filteredData.length}
                      itemsPerPage={itemsPerPage}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                </>
              ) : (
                /* ── Unified "All Staff" Table (mixed view — no teaching-specific columns) ── */
                <>
                  <table className="directory-table">
                    <thead>
                      <tr>
                        <th>Staff Member</th>
                        <th>Employee ID</th>
                        <th>Department</th>
                        <th>Category</th>
                        <th>Designation</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedData.map((row) => {
                        const isTeaching = (row.staff_category || 'TEACHING') === 'TEACHING';
                        return (
                          <tr key={row.id} onClick={() => setSelectedPerson(row)} style={{ cursor: 'pointer' }}>
                            <td data-label="Staff Member">
                              <div className="u-text-white u-font-semibold">{row.user_first_name} {row.user_last_name}</div>
                              <div className="u-text-xs u-text-text-muted">{row.user_email || '—'}</div>
                            </td>
                            <td data-label="Employee ID">
                              <span className="staff-id-mono">{row.employee_id || '—'}</span>
                            </td>
                            <td data-label="Department">{row.department_name || 'Unassigned'}</td>
                            <td data-label="Category">
                              {isTeaching ? (
                                <span className="staff-cat-badge staff-cat-badge--teaching">Teaching</span>
                              ) : (
                                <span className="staff-cat-badge staff-cat-badge--admin">Administrative</span>
                              )}
                            </td>
                            <td data-label="Designation">
                              {isTeaching
                                ? (row.specialization ? `${row.specialization} Teacher` : 'Teacher')
                                : (row.designation_display || row.designation || 'General Staff')}
                            </td>
                            <td data-label="Status">
                              <span className={`staff-status-dot ${row.is_active ? 'staff-status-dot--active' : 'staff-status-dot--inactive'}`}>
                                {row.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="u-mt-4">
                    <Pagination
                      currentPage={currentPage}
                      totalItems={filteredData.length}
                      itemsPerPage={itemsPerPage}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      </GlassCard>
    </div>
  );
}