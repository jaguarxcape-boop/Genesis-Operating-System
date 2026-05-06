import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, User, Tag, Clock, GraduationCap, ChevronRight } from 'lucide-react';
import { studentGetSubjects } from '../../api/student/student';
import './StudentPages.css';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 }
};

export default function StudentSubjects() {
  const [data, setData] = useState({ subjects: [], form: '', term: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    studentGetSubjects()
      .then(res => {
        setData(res);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const getSubjectIcon = (name) => {
    const n = name.toLowerCase();
    if (n.includes('math')) return < GraduationCap className="u-w-6 u-h-6" />;
    if (n.includes('science') || n.includes('integrated')) return <BookOpen className="u-w-6 u-h-6" />;
    if (n.includes('english') || n.includes('language')) return <Tag className="u-w-6 u-h-6" />;
    return <BookOpen className="u-w-6 u-h-6" />;
  };

  if (loading) {
    return (
      <div className="u-flex-center u-min-h-60vh">
        <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-primary-accent"></div>
      </div>
    );
  }

  return (
    <div className="student-pages-container">
      <header className="page-header">
        <div className="header-meta">
          <h1>My Academic Subjects</h1>
          <div className="context-pills">
            <span className="pill-premium accent">{data.form || 'Class N/A'}</span>
            <span className="pill-premium">{data.term || 'Term N/A'}</span>
          </div>
        </div>
      </header>

      {error ? (
        <div className="glass-panel u-p-8 u-text-center">
            <p className="u-text-red-400 u-mb-4">Error loading academic records: {error}</p>
            <button onClick={() => window.location.reload()} className="btn-glass">Retry Connection</button>
        </div>
      ) : data.subjects.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-panel empty-state-premium"
        >
          <div className="empty-state-decoration"></div>
          <div className="empty-icon-luminous">
            <BookOpen size={48} className="icon-glow" />
          </div>
          <h2 className="u-text-3xl u-font-extrabold u-mb-4">
            <span className="text-gradient">No Subjects Found</span>
          </h2>
          <p className="empty-state-description">
            Your academic portfolio for the <strong>{data.term || 'Current Term'}</strong> hasn't been finalized yet. 
            Assignments and curriculum details will appear here once your Class Teacher completes the registration.
          </p>
          <div className="empty-state-footer">
            <span className="status-pill-subtle">Awaiting Finalization</span>
          </div>
        </motion.div>
      ) : (
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="subjects-grid"
        >
          {data.subjects.map((subj) => (
            <motion.div 
              key={subj.id} 
              variants={itemVariants}
              className="glass-card subject-card"
            >
              <div className="u-flex-between">
                <div className="subject-icon-box">
                  {getSubjectIcon(subj.name)}
                </div>
                <ChevronRight className="u-text-slate-700 u-w-5 u-h-5" />
              </div>

              <div className="subject-info">
                <h3>{subj.name}</h3>
                <div className="teacher-tag">
                  <User className="u-w-3.5 u-h-4" />
                  <span>{subj.teacher}</span>
                </div>
              </div>

              <div className="subject-footer">
                <span className="category-badge">{subj.category}</span>
                <div className="u-flex u-items-center u-gap-1 u-text-10px u-text-slate-500 u-uppercase u-font-bold">
                    <Clock className="u-w-3 u-h-3" />
                    <span>2025/26</span>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}

