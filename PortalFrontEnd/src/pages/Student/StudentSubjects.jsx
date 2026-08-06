import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, User, Hash, Globe, Shapes, ChevronRight, AlertCircle } from 'lucide-react';
import { studentGetSubjects } from '../../api/student/student';
import { useAuth } from '../../hooks/useAuth';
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
  const { user } = useAuth();
  const firstName = user?.first_name || 'Student';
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
    if (n.includes('math') || n.includes('numeracy')) return <Hash size={24} className="icon-math" />;
    if (n.includes('science') || n.includes('integrated')) return <Shapes size={24} className="icon-science" />;
    if (n.includes('english') || n.includes('language') || n.includes('literacy')) return <BookOpen size={24} className="icon-language" />;
    if (n.includes('creative') || n.includes('arts')) return <Shapes size={24} className="icon-creative" />;
    if (n.includes('owop') || n.includes('world')) return <Globe size={24} className="icon-world" />;
    return <BookOpen size={24} className="icon-default" />;
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
      </div>
    );
  }

  // Calculate unique teachers
  const uniqueTeachers = new Set(data.subjects.filter(s => s.teacher).map(s => s.teacher)).size;

  return (
    <div className="student-pages-container">
      <header className="subject-hero">
        <div className="subject-hero-greeting">Good Afternoon, {firstName} 👋</div>
        <h1 className="subject-hero-title">Your Learning Journey</h1>

        <div className="subject-hero-meta">
          <span className="highlight">{data.form || 'Class N/A'}</span>
          <span className="dot">•</span>
          <span>{data.term || 'Term N/A'}</span>
          <span className="dot">•</span>
          <span>2026 Academic Year</span>
        </div>

        <div className="subject-hero-stats">
          <div className="subject-hero-stat-item">
            <span className="subject-hero-stat-value">{data.subjects.length}</span>
            <span className="subject-hero-stat-label">Subjects</span>
          </div>
          <div className="subject-hero-divider"></div>
          <div className="subject-hero-stat-item">
            <span className="subject-hero-stat-value">{uniqueTeachers}</span>
            <span className="subject-hero-stat-label">Teachers</span>
          </div>
        </div>
      </header>

      {error ? (
        <div className="neu-card empty-state-premium">
          <p style={{ color: '#f87171', marginBottom: '1rem' }}>Error loading academic records: {error}</p>
          <button onClick={() => window.location.reload()} className="neu-button">Retry Connection</button>
        </div>
      ) : data.subjects.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="neu-card empty-state-premium"
        >
          <div className="empty-state-decoration"></div>
          <div className="empty-icon-luminous">
            <BookOpen size={48} className="icon-glow" />
          </div>
          <h2 style={{ fontSize: '1.875rem', fontWeight: 800, marginBottom: '1rem' }}>
            <span className="text-gradient">No Subjects Found</span>
          </h2>
          <p className="empty-state-description">
            Your academic portfolio for the <strong>{data.term || 'Current Term'}</strong> hasn't been finalized yet.
            Assignments and curriculum details will appear here once your Class Teacher completes the registration.
          </p>
          <div className="empty-state-footer">
            <span className="neu-chip-subtle">Awaiting Finalization</span>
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
              className="neu-card subject-card"
            >
              <div className="subject-card-top">
                <div className="subject-icon-wrapper">
                  {getSubjectIcon(subj.name)}
                </div>
                <div className="subject-info-block">
                  <h3>{subj.name}</h3>

                  {subj.teacher ? (
                    <div className="teacher-info">
                      <div className="teacher-avatar">
                        <User size={14} color="#94a3b8" />
                      </div>
                      <div className="teacher-details">
                        <span className="teacher-label">Teacher</span>
                        <span className="teacher-name">{subj.teacher}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="teacher-unassigned">
                      <AlertCircle size={14} />
                      <span>Teacher Not Assigned</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="subject-card-bottom">

                <button className="btn-open-subject">
                  <span className="category-badge">{subj.category}</span>
                </button>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}

