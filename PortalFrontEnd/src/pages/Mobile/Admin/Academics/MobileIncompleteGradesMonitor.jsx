import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getAcademicRecordsMonitor } from '../../../../api/admin/academics';
import { usePremiumNotification } from '../../../../context/PremiumNotificationProvider';
import { Bell, ChevronRight, User, Users, AlertTriangle, CheckCircle2, MoreVertical, X } from 'lucide-react';
import './MobileIncompleteGradesMonitor.css';

export default function MobileIncompleteGradesMonitor() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [viewMode, setViewMode] = useState('CLASS'); // 'CLASS' | 'TEACHER'
  const [expandedItem, setExpandedItem] = useState(null);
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

  const handleRemindTeacher = (teacherName) => {
    notify({ 
      type: 'success', 
      message: `Reminder sent to ${teacherName}.` 
    });
  };

  if (loading) {
    return (
      <div className="mobile-loading-screen">
        <div className="spinner"></div>
        <p>Loading academic records...</p>
      </div>
    );
  }

  if (!data) return null;

  const { overview, by_class, by_teacher } = data;
  const activeList = viewMode === 'CLASS' ? by_class : by_teacher;

  return (
    <div className="mobile-records-container">
      {/* NATIVE HEADER */}
      <header className="mobile-native-header">
        <h1>Academic Records</h1>
        <div className="header-actions">
          <button className="icon-btn"><MoreVertical size={20} /></button>
        </div>
      </header>

      {/* SWIPEABLE STATS CAROUSEL */}
      <div className="mobile-stats-carousel">
        <div className="mobile-stat-card class-card">
          <div className="stat-header">
            <div className="icon-wrapper"><Users size={18} /></div>
            <span className="stat-title">Total Classes</span>
          </div>
          <div className="stat-value-large">{overview.total_classes}</div>
          <div className="stat-progress-bar">
            <div 
              className="progress-fill" 
              style={{ width: `${(overview.classes_complete / overview.total_classes) * 100}%` }} 
            />
          </div>
          <div className="stat-footer-text">
            <span><strong className="success-text">{overview.classes_complete}</strong> Complete</span>
            <span><strong className="warning-text">{overview.classes_attention}</strong> Needs Attention</span>
          </div>
        </div>

        <div className="mobile-stat-card student-card">
          <div className="stat-header">
            <div className="icon-wrapper"><User size={18} /></div>
            <span className="stat-title">Total Students</span>
          </div>
          <div className="stat-value-large">{overview.total_students}</div>
          <div className="stat-progress-bar info">
            <div 
              className="progress-fill" 
              style={{ width: `${overview.completion_pct}%` }} 
            />
          </div>
          <div className="stat-footer-text">
            <span><strong className="info-text">{overview.completion_pct}%</strong> Completion</span>
            <span><strong className="error-text">{overview.total_missing_grades}</strong> Missing Grades</span>
          </div>
        </div>
      </div>

      {/* NEEDS ATTENTION ALERT */}
      {overview.classes_attention > 0 && (
        <div className="mobile-alert-banner warning">
          <div className="alert-icon-wrap"><AlertTriangle size={20} /></div>
          <div className="alert-content">
            <h4>Needs Attention</h4>
            <p>{overview.classes_attention} class{overview.classes_attention === 1 ? '' : 'es'} incomplete</p>
          </div>
        </div>
      )}

      {/* SEGMENTED CONTROL */}
      <div className="mobile-segmented-control-wrapper">
        <div className="mobile-segmented-control">
          <button 
            className={`segment ${viewMode === 'CLASS' ? 'active' : ''}`}
            onClick={() => setViewMode('CLASS')}
          >
            By Class
          </button>
          <button 
            className={`segment ${viewMode === 'TEACHER' ? 'active' : ''}`}
            onClick={() => setViewMode('TEACHER')}
          >
            By Teacher
          </button>
        </div>
      </div>

      {/* NATIVE LIST VIEW */}
      <div className="mobile-list-view">
        {activeList.length === 0 ? (
          <div className="mobile-empty-state">
            <CheckCircle2 size={48} className="success-text" />
            <h3>All Clear!</h3>
            <p>No missing records found.</p>
          </div>
        ) : (
          activeList.map((item, idx) => {
            const isClass = viewMode === 'CLASS';
            const title = isClass ? `${item.class_name}` : item.teacher_name;
            const subtitle = isClass ? item.subject_name : `${item.classes_affected} Classes Affected`;
            
            return (
              <div 
                key={idx} 
                className="mobile-list-item"
                onClick={() => setExpandedItem({ type: viewMode, data: item })}
              >
                <div className="list-item-content">
                  <h4>{title}</h4>
                  <p>{subtitle}</p>
                  <span className="issue-pill">
                    {item.incomplete_count} Incomplete
                  </span>
                </div>
                <div className="list-item-chevron">
                  <ChevronRight size={20} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* BOTTOM SHEET (FULL SCREEN TAKEOVER FOR DETAILS) */}
      <AnimatePresence>
        {expandedItem && (
          <motion.div 
            className="mobile-bottom-sheet-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setExpandedItem(null)}
          >
            <motion.div 
              className="mobile-bottom-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-header">
                <div className="sheet-drag-handle"></div>
                <button className="sheet-close" onClick={() => setExpandedItem(null)}>
                  <X size={24} />
                </button>
                <h2>
                  {expandedItem.type === 'CLASS' 
                    ? expandedItem.data.class_name 
                    : expandedItem.data.teacher_name}
                </h2>
                <p className="sheet-subtitle">
                  {expandedItem.type === 'CLASS' 
                    ? expandedItem.data.subject_name 
                    : 'Missing Requirements'}
                </p>
              </div>

              <div className="sheet-content">
                <button 
                  className="mobile-primary-btn"
                  onClick={() => {
                    handleRemindTeacher(expandedItem.type === 'CLASS' ? expandedItem.data.teacher_name : expandedItem.data.teacher_name);
                    setExpandedItem(null);
                  }}
                >
                  <Bell size={18} /> Remind {expandedItem.type === 'CLASS' ? 'Teacher' : 'Them'} Now
                </button>

                <div className="sheet-list">
                  <h3 className="sheet-section-title">Missing Records</h3>
                  {expandedItem.type === 'CLASS' ? (
                    expandedItem.data.students.map((stu, sIdx) => (
                      <div key={sIdx} className="sheet-student-card">
                        <div className="student-name"><User size={14} /> {stu.student_name}</div>
                        <div className="missing-tags-mobile">
                          {stu.missing.map((m, mIdx) => (
                            <span key={mIdx} className="tag">{m}</span>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    expandedItem.data.details.map((det, dIdx) => (
                      <div key={dIdx} className="sheet-student-card">
                        <div className="student-class-meta">
                          <span className="badge">{det.class_name}</span>
                          <span className="sub">{det.subject_name}</span>
                        </div>
                        <div className="student-name"><User size={14} /> {det.student_name}</div>
                        <div className="missing-tags-mobile">
                          {det.missing.map((m, mIdx) => (
                            <span key={mIdx} className="tag">{m}</span>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
