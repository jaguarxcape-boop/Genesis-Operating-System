import React from 'react';
import { GraduationCap, Settings } from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function SubjectDetailView({
  data,
  selectedSubjectId,
  setSelectedSubjectId,
  selectedDeptId,
  setSelectedFormId,
  focusTermId,
  handleEdit
}) {
  const deptData = data.depts.find(d => d.id === selectedDeptId);
  const subjectData = data.subjects.find(s => s.id === selectedSubjectId);
  if (!subjectData) return null;

  const subjectForms = (subjectData.forms || [])
    .map(fid => data.forms.find(f => f.id === fid))
    .filter(Boolean);

  const subjectAssignments = data.assignments.filter(
    a => a.subject === selectedSubjectId && a.term === focusTermId
  );

  return (
    <div className="u-flex-col u-w-full fade-in">
      {/* Nav */}
      <div className="academics-detail-nav-bar">
        <PremiumButton variant="glass" size="sm" onClick={() => setSelectedSubjectId(null)}>
          &larr; Back to {deptData?.name}
        </PremiumButton>
        <div className="academics-nav-actions-group">
          <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(subjectData, 'subject')}>
            <Settings className="icon-xs u-mr-2" /> Curriculum Settings
          </PremiumButton>
        </div>
      </div>

      {/* Subject Header */}
      <div className="term-focus-header u-mb-8">
        <div className="term-focus-main">
          <div className="term-focus-icon"><GraduationCap size={24} /></div>
          <div className="term-focus-info">
            <h2 className="focus-title">{subjectData.name}</h2>
            <p className="focus-subtitle">Curriculum &amp; Deployment</p>
          </div>
        </div>
      </div>

      <div className="u-flex-col u-gap-6 u-w-full">
        {/* Deployed Classes */}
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

        {/* Assigned Teachers */}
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

