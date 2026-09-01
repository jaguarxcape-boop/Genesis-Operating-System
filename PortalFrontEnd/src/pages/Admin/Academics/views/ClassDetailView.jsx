import React from 'react';
import {
  Layers, Users, Settings, Download, Search,
  ArrowUpDown, ArrowUp, ArrowDown, Eye, Edit2, Trash2, MoreVertical, BookOpen
} from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';
import {
  formatDate, getStudentInitials, normalizeEnrollmentStatus, getEnrollmentDateValue
} from '../utils/academicsUtils';

export default function ClassDetailView({
  data,
  selectedDeptId,
  selectedFormId,
  setSelectedFormId,
  setSelectedSubjectId,
  focusYearId,
  handleEdit,
  handleDeleteForm,
  openAddModal,
  openSubjectRosterModal,
  openEnrollmentProfile,
  handleEditEnrollment,
  handleRemoveEnrollment,
  exportEnrollmentsCsv,
  canDeleteAcademics,
  // Pagination & search state
  recentSearchInput,
  setRecentSearchInput,
  recentSortKey,
  recentSortDir,
  handleRecentSort,
  recentPage,
  setRecentPage,
  recentPageSize
}) {
  const deptData = data.depts.find(d => d.id === selectedDeptId);
  const formData = data.forms.find(f => f.id === selectedFormId);
  if (!formData) return null;

  const formSubjects = data.subjects.filter(s => s.forms && s.forms.some(fid => String(fid) === String(selectedFormId)));
  const formEnrollments = (data.enrollments || []).filter(e =>
    String(e.form) === String(selectedFormId) &&
    (e.is_current || (focusYearId && String(e.academic_year) === String(focusYearId)))
  );

  const recentSearchQuery = recentSearchInput.trim().toLowerCase();
  const filteredEnrollments = formEnrollments.filter(e => {
    if (!recentSearchQuery) return true;
    return (e.student_name || '').toLowerCase().includes(recentSearchQuery) ||
      (e.admission_number || '').toLowerCase().includes(recentSearchQuery);
  });

  const sortedEnrollments = [...filteredEnrollments].sort((a, b) => {
    const aVal = recentSortKey === 'date_enrolled'
      ? new Date(getEnrollmentDateValue(a) || 0).getTime()
      : (a.student_name || '').toLowerCase();
    const bVal = recentSortKey === 'date_enrolled'
      ? new Date(getEnrollmentDateValue(b) || 0).getTime()
      : (b.student_name || '').toLowerCase();
    if (aVal < bVal) return recentSortDir === 'asc' ? -1 : 1;
    if (aVal > bVal) return recentSortDir === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.max(1, Math.ceil(sortedEnrollments.length / recentPageSize));
  const safePage = Math.min(recentPage, totalPages);
  const startIdx = sortedEnrollments.length === 0 ? 0 : (safePage - 1) * recentPageSize;
  const paged = sortedEnrollments.slice(startIdx, startIdx + recentPageSize);
  const endIdx = startIdx + paged.length;

  const SortIcon = ({ column }) => {
    if (recentSortKey !== column) return <ArrowUpDown size={13} />;
    return recentSortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;
  };

  return (
    <div className="u-flex-col u-w-full fade-in">
      {/* Nav */}
      <div className="academics-detail-nav-bar">
        <PremiumButton variant="glass" size="sm" onClick={() => setSelectedFormId(null)}>
          &larr; Back to {deptData?.name}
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

      {/* Class Header */}
      <div className="term-focus-header u-mb-8">
        <div className="term-focus-main">
          <div className="term-focus-icon"><Layers size={24} /></div>
          <div className="term-focus-info">
            <h2 className="focus-title">{formData.name}</h2>
            <p className="focus-subtitle">Class Profile &amp; Enrollment</p>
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
        {/* Subjects */}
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
                        {s.is_core
                          ? <span className="subject-type-badge core">CORE</span>
                          : <span className="subject-type-badge elective">ELECTIVE</span>}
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
                              <Users size={14} /><span>👥 Manage Roster</span>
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

        {/* Enrollments */}
        <section className="recent-enrollments-panel">
          <div className="recent-enrollments-header">
            <div>
              <h3 className="admin-subtitle">Recent Enrollments ({formEnrollments.length})</h3>
              <p className="recent-enrollments-subtitle">Search, sort, export, and open student profiles.</p>
            </div>
            <PremiumButton variant="glass" size="sm" onClick={() => exportEnrollmentsCsv(sortedEnrollments, formData.name)}>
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
                Showing {sortedEnrollments.length === 0 ? 0 : startIdx + 1}–{endIdx} of {sortedEnrollments.length}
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
                      {paged.length > 0 ? paged.map((e) => {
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
                            <td data-label="Actions" className="academics-row-actions" onClick={(ev) => ev.stopPropagation()}>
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
                        <tr><td colSpan="6" className="academics-empty-table-cell">No enrollments match your search.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="academics-students-pagination">
                  <span>{sortedEnrollments.length === 0 ? '0–0' : `${startIdx + 1}–${endIdx}`} of {sortedEnrollments.length}</span>
                  <div className="academics-pagination-actions">
                    <button type="button" onClick={() => setRecentPage(p => Math.max(1, p - 1))} disabled={safePage <= 1}>Prev</button>
                    <button type="button" onClick={() => setRecentPage(p => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>Next</button>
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

