import React, { useState, useEffect } from 'react';
import { getAcademicRecordsMonitor } from '../../../api/admin/academics';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { Bell, ChevronDown, ChevronRight, User, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';
import './IncompleteGradesMonitor.css';

export default function IncompleteGradesMonitor() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [viewMode, setViewMode] = useState('CLASS'); // 'CLASS' | 'TEACHER'
  const [expandedItems, setExpandedItems] = useState(new Set());
  const { notify } = usePremiumNotification();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getAcademicRecordsMonitor();
      setData(res);
    } catch (err) {
      notify({ type: 'error', message: 'Failed to load Academic Records Monitor' });
    } finally {
      setLoading(false);
    }
  };

  const toggleExpand = (id) => {
    setExpandedItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleRemindTeacher = (teacherName) => {
    // Placeholder for actual notification logic
    notify({ 
      type: 'success', 
      message: `Reminder sent to ${teacherName} regarding incomplete records.` 
    });
  };

  if (loading) {
    return (
      <div className="monitor-loading">
        <div className="spinner"></div>
        <p>Loading academic records overview...</p>
      </div>
    );
  }

  if (!data) return null;

  const { overview, by_class, by_teacher } = data;

  return (
    <div className="incomplete-monitor-container">
      {/* OVERVIEW SECTION */}
      <section className="monitor-overview">
        <h2 className="monitor-section-title">Academic Records Overview</h2>
        
        <div className="overview-stats-grid">
          <div className="stat-card">
            <div className="stat-icon class-icon"><Users size={20} /></div>
            <div className="stat-content">
              <span className="stat-label">Total Classes</span>
              <span className="stat-value">{overview.total_classes}</span>
              <div className="stat-footer">
                <span className="stat-sub-value success">{overview.classes_complete} Complete</span>
                <span className="stat-separator">•</span>
                <span className="stat-sub-value warning">{overview.classes_attention} Need Attention</span>
              </div>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-icon student-icon"><User size={20} /></div>
            <div className="stat-content">
              <span className="stat-label">Total Students Enrolled</span>
              <span className="stat-value">{overview.total_students}</span>
              <div className="stat-footer">
                <span className="stat-sub-value info">{overview.completion_pct}% Completion Rate</span>
                <span className="stat-separator">•</span>
                <span className="stat-sub-value error">{overview.total_missing_grades} Missing Grades</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* NEEDS ATTENTION SECTION */}
      <section className="monitor-needs-attention">
        <div className="attention-header">
          <div className="attention-title">
            <AlertTriangle className="attention-icon" size={24} />
            <div>
              <h3>Needs Attention</h3>
              <p>{overview.classes_attention} class{overview.classes_attention === 1 ? '' : 'es'} {overview.classes_attention === 1 ? 'has' : 'have'} incomplete academic records</p>
            </div>
          </div>
          
          <div className="view-toggle">
            <button 
              className={`toggle-btn ${viewMode === 'CLASS' ? 'active' : ''}`}
              onClick={() => setViewMode('CLASS')}
            >
              By Class
            </button>
            <button 
              className={`toggle-btn ${viewMode === 'TEACHER' ? 'active' : ''}`}
              onClick={() => setViewMode('TEACHER')}
            >
              By Teacher
            </button>
          </div>
        </div>

        {viewMode === 'CLASS' && (
          <div className="monitor-list">
            {by_class.length === 0 ? (
              <div className="all-clear-state">
                <CheckCircle2 size={48} />
                <h4>All clear!</h4>
                <p>No missing grades found in any class.</p>
              </div>
            ) : (
              by_class.map((cData, idx) => {
                const id = `class_${idx}`;
                const isExpanded = expandedItems.has(id);
                return (
                  <div key={id} className={`monitor-card ${isExpanded ? 'expanded' : ''}`}>
                    <div className="monitor-card-header" onClick={() => toggleExpand(id)}>
                      <div className="monitor-card-primary">
                        {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        <div className="card-title-group">
                          <h4>{cData.class_name} — {cData.subject_name}</h4>
                          <span className="card-subtitle">{cData.incomplete_count} incomplete {cData.issue_type ? cData.issue_type.toLowerCase() : 'records'} · {cData.teacher_name}</span>
                        </div>
                      </div>
                      <div className="monitor-card-actions">
                        <span className="status-badge warning">Needs Attention</span>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="monitor-card-body">
                        <div className="teacher-action-bar">
                          <span>Responsible Teacher: <strong>{cData.teacher_name}</strong></span>
                          <button 
                            className="remind-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemindTeacher(cData.teacher_name);
                            }}
                          >
                            <Bell size={14} /> Remind Teacher
                          </button>
                        </div>
                        
                        <table className="details-table">
                          <thead>
                            <tr>
                              <th>Student Name</th>
                              <th>Missing Components</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cData.students.map((stu, sIdx) => (
                              <tr key={sIdx}>
                                <td>{stu.student_name}</td>
                                <td>
                                  <div className="missing-tags">
                                    {stu.missing.map((m, mIdx) => (
                                      <span key={mIdx} className="missing-tag">{m}</span>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {viewMode === 'TEACHER' && (
          <div className="monitor-list">
            {by_teacher.length === 0 ? (
              <div className="all-clear-state">
                <CheckCircle2 size={48} />
                <h4>All clear!</h4>
                <p>All teachers have completed their grading.</p>
              </div>
            ) : (
              by_teacher.map((tData, idx) => {
                const id = `teacher_${idx}`;
                const isExpanded = expandedItems.has(id);
                return (
                  <div key={id} className={`monitor-card ${isExpanded ? 'expanded' : ''}`}>
                    <div className="monitor-card-header" onClick={() => toggleExpand(id)}>
                      <div className="monitor-card-primary">
                        {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        <div className="card-title-group">
                          <h4>{tData.teacher_name}</h4>
                          <span className="card-subtitle">
                            {tData.incomplete_count} incomplete {
                              tData.details && tData.details.length > 0 
                                ? Array.from(new Set(tData.details.map(d => d.issue_type || 'records'))).join(' & ') 
                                : 'records'
                            } across {tData.classes_affected} class{tData.classes_affected === 1 ? '' : 'es'}
                          </span>
                        </div>
                      </div>
                      <div className="monitor-card-actions">
                        <button 
                          className="remind-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemindTeacher(tData.teacher_name);
                          }}
                        >
                          <Bell size={14} /> Remind Teacher
                        </button>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="monitor-card-body">
                        <div className="teacher-subjects">
                          <strong>Subjects Affected:</strong> {tData.subjects.join(', ')}
                        </div>
                        
                        <table className="details-table">
                          <thead>
                            <tr>
                              <th>Class</th>
                              <th>Subject</th>
                              <th>Student</th>
                              <th>Missing Components</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tData.details.map((det, dIdx) => (
                              <tr key={dIdx}>
                                <td>{det.class_name}</td>
                                <td>{det.subject_name}</td>
                                <td>{det.student_name}</td>
                                <td>
                                  <div className="missing-tags">
                                    {det.missing.map((m, mIdx) => (
                                      <span key={mIdx} className="missing-tag">{m}</span>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
