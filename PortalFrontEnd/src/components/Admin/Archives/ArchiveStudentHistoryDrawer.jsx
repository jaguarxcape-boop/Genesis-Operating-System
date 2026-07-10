import React, { useEffect } from 'react';
import { X, History } from 'lucide-react';
import { useArchiveStore } from '../../../store/archiveStore';

const ArchiveStudentHistoryDrawer = ({ studentId, onClose }) => {
  const { studentHistory, fetchStudentHistory, clearStudentHistory, isLoading } = useArchiveStore();

  useEffect(() => {
    if (studentId) {
      fetchStudentHistory(studentId);
    }
    return () => clearStudentHistory();
  }, [studentId, fetchStudentHistory, clearStudentHistory]);

  return (
    <div 
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 1000,
        display: studentId ? 'flex' : 'none',
        justifyContent: 'flex-end',
        transition: 'opacity 0.3s ease'
      }}
      onClick={onClose}
    >
      <div 
        className="glass-card"
        style={{
          width: '100%', maxWidth: '600px', height: '100%',
          transform: studentId ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.3s ease',
          display: 'flex', flexDirection: 'column',
          borderLeft: '1px solid rgba(255, 255, 255, 0.1)',
          background: 'var(--color-surface)',
          boxShadow: '-5px 0 25px rgba(0,0,0,0.5)'
        }} 
        onClick={e => e.stopPropagation()}
      >
        <div style={{ padding: 'var(--spacing-lg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--genesis-gold)', fontFamily: 'var(--font-heading)', margin: 0 }}>
            <History size={24} /> Student Trajectory
          </h3>
          <button 
            onClick={onClose} 
            style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            <X size={24} />
          </button>
        </div>
        
        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-md)' }}>
          {isLoading || !studentHistory ? (
            <div>
              <div className="skeleton-box skeleton-title" style={{ marginBottom: '2rem' }}></div>
              <div className="skeleton-box skeleton-table-row"></div>
              <div className="skeleton-box skeleton-table-row"></div>
              <div className="skeleton-box skeleton-table-row"></div>
            </div>
          ) : (
            <div>
              {studentHistory.grades?.length > 0 && (
                <div style={{ marginBottom: 'var(--spacing-md)', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                  {studentHistory.grades[0].student_name} ({studentHistory.grades[0].admission_number})
                </div>
              )}
              {studentHistory.grades?.length === 0 ? (
                <div className="empty-state">No recorded grades found across archives.</div>
              ) : (
                <table className="genesis-table" style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.1)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '12px 8px' }}>Form</th>
                      <th style={{ padding: '12px 8px' }}>Term</th>
                      <th style={{ padding: '12px 8px' }}>Subject</th>
                      <th style={{ padding: '12px 8px' }}>Score</th>
                      <th style={{ padding: '12px 8px' }}>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentHistory.grades.map(grade => (
                      <tr key={grade.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                        <td style={{ padding: '12px 8px' }}>{grade.form_name}</td>
                        <td style={{ padding: '12px 8px' }}>{grade.term_name}</td>
                        <td style={{ padding: '12px 8px' }}>{grade.subject_name}</td>
                        <td style={{ padding: '12px 8px', fontWeight: 'bold' }}>{grade.total_score}</td>
                        <td style={{ padding: '12px 8px', color: 'var(--genesis-gold)' }}>{grade.grade_letter}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default ArchiveStudentHistoryDrawer;
