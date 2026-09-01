import React from 'react';
import {
  Building2, Layers, GraduationCap, Users, User, UserX, Hash,
  Settings, Plus, Edit2, Eye, List, LayoutGrid
} from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function DepartmentDetailView({
  data,
  selectedDeptId,
  setSelectedDeptId,
  setSelectedFormId,
  setSelectedSubjectId,
  viewMode,
  setViewMode,
  handleEdit,
  handleDeleteDept,
  openAddModal,
  canDeleteAcademics
}) {
  const deptData = data.depts.find(d => d.id === selectedDeptId);
  if (!deptData) return null;

  const deptForms = data.forms.filter(f => f.department === selectedDeptId);
  const deptSubjects = data.subjects.filter(s => s.department === selectedDeptId);

  return (
    <div className="u-flex-col u-w-full fade-in">
      {/* Nav Bar */}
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

      {/* Dept Header */}
      <div className="term-focus-header u-mb-8">
        <div className="term-focus-main">
          <div className="term-focus-icon"><Building2 size={24} /></div>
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
                  <UserX size={14} /><span>Vacant</span>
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

      {/* View Toggle */}
      <div className="u-flex-center-between u-mb-4">
        <h3 className="admin-subtitle">Classes in {deptData.name}</h3>
        <div className="academics-view-toggle">
          <button type="button" className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')} title="Compact List View">
            <List size={16} /> List View
          </button>
          <button type="button" className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')} title="Card Grid View">
            <LayoutGrid size={16} /> Grid View
          </button>
        </div>
      </div>

      {/* Classes */}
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
                        <div className="dept-icon-circle"><Layers size={15} className="u-text-cyan-400" /></div>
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
                          <Edit2 size={13} /><span>Edit</span>
                        </button>
                        <button type="button" className="action-icon-btn primary" onClick={() => setSelectedFormId(f.id)} title="View Details">
                          <Eye size={13} /><span>View</span>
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

      {/* Subjects */}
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
                        <div className="dept-icon-circle"><GraduationCap size={15} className="u-text-cyan-400" /></div>
                        <span className="row-title-main">{s.name}</span>
                      </div>
                    </td>
                    <td><span className="u-font-mono u-text-cyan-300 u-bg-slate-800/80 u-px-2 u-py-1 u-rounded u-text-xs">{s.code}</span></td>
                    <td>
                      {s.is_core
                        ? <span className="subject-type-badge core">CORE</span>
                        : <span className="subject-type-badge elective">ELECTIVE</span>}
                    </td>
                    <td className="u-text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="u-flex-row u-gap-1.5 u-justify-end">
                        <button type="button" className="action-icon-btn glass" onClick={() => handleEdit(s, 'subject')} title="Modify Subject">
                          <Edit2 size={13} /><span>Edit</span>
                        </button>
                        <button type="button" className="action-icon-btn primary" onClick={() => setSelectedSubjectId(s.id)} title="View Details">
                          <Eye size={13} /><span>View</span>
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
                    {s.is_core
                      ? <span className="subject-type-badge core">CORE</span>
                      : <span className="subject-type-badge elective">ELECTIVE</span>}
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
}

