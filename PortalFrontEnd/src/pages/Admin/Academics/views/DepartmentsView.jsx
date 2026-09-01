import React from 'react';
import { Building2, Layers, GraduationCap, Users, UserCheck, UserX, Edit2, Settings, Search, List, LayoutGrid } from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function DepartmentsView({
  data,
  searchTerm,
  setSearchTerm,
  viewMode,
  setViewMode,
  setSelectedDeptId,
  handleEdit,
  openAddModal
}) {
  const filteredDepts = data.depts.filter(d => {
    const searchLower = searchTerm.toLowerCase();
    if (!searchLower) return true;
    const matchesDept = d.name.toLowerCase().includes(searchLower);
    const matchesClass = data.forms.some(f => f.department === d.id && (f.name.toLowerCase().includes(searchLower) || f.code.toLowerCase().includes(searchLower)));
    const matchesSubject = data.subjects.some(s => s.department === d.id && (s.name.toLowerCase().includes(searchLower) || s.code.toLowerCase().includes(searchLower)));
    return matchesDept || matchesClass || matchesSubject;
  });

  return (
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
                {filteredDepts.map(d => {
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
                            <UserX size={13} /><span>None</span>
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
                            <Edit2 size={13} /><span>Edit</span>
                          </button>
                          <button type="button" className="action-icon-btn primary" onClick={() => { setSelectedDeptId(d.id); openAddModal('subject'); }} title="Manage Subjects">
                            <GraduationCap size={13} /><span>Subjects</span>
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
            {filteredDepts.map(d => {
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
                            <UserCheck size={14} className="u-text-cyan-400" />
                            <span>HOD: <span className="u-text-white">{d.head_of_department_name}</span></span>
                          </>
                        ) : (
                          <span className="unassigned-hod-pill" title="No Head of Department assigned">
                            <UserX size={14} /><span>Vacant</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="academic-status-badge active">Core Dept</div>
                  </div>
                  <div className="card-stats-row u-mt-2">
                    <div className="stat-pill active"><Layers className="icon-xs" /><span>{deptForms} Classes</span></div>
                    <div className="stat-pill active"><GraduationCap className="icon-xs" /><span>{deptSubjects} Subjects</span></div>
                    <div className="stat-pill active"><Users className="icon-xs" /><span>{d.student_count || 0} Students</span></div>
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
            })}
          </div>
        )
      ) : (
        <div className="empty-state-academics">
          <Building2 className="icon-lg u-mb-4 u-opacity-20" />
          <p>No departments registered in the school structure.</p>
        </div>
      )}
    </div>
  );
}

