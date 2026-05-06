import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, CheckCircle, Clock, Filter, Search, TrendingUp, BarChart2 } from 'lucide-react';
import { studentGetGrades } from '../../api/student/student';
import './StudentPages.css';

export default function StudentGrades() {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    studentGetGrades()
      .then(data => setGrades(data.grades || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const getPillClass = (remark) => {
    const r = remark?.toLowerCase();
    if (r === 'excellent') return 'excellent';
    if (r === 'very good' || r === 'good') return 'good';
    if (r === 'credit') return 'credit';
    if (r === 'pass') return 'pass';
    if (r === 'fail') return 'fail';
    return 'pass';
  };

  const filteredGrades = grades.filter(g => 
    g.subject?.toLowerCase().includes(search.toLowerCase())
  );

  const avgScore = grades.length > 0
    ? (grades.reduce((sum, g) => sum + (g.score || 0), 0) / grades.length).toFixed(1)
    : '0.0';

  const completedCount = grades.filter(g => g.is_complete).length;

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
          <h1>Examination Performance</h1>
          <div className="context-pills">
            <span className="pill-premium accent">Current Term</span>
            <span className="pill-premium">Certified Records</span>
          </div>
        </div>
        
        <div className="glass-panel u-flex u-items-center u-px-4 u-h-12 u-w-full u-max-w-md">
            <Search className="u-text-slate-500 u-w-5 u-h-5 u-mr-3" />
            <input 
                type="text" 
                placeholder="Search subject results..." 
                className="u-bg-transparent u-border-none u-text-white u-w-full u-outline-none"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
        </div>
      </header>

      <div className="grades-summary">
        <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="glass-card summary-tile"
        >
            <div className="summary-value text-gradient">{avgScore}</div>
            <div className="summary-label">Average Score</div>
            <div className="u-flex-center u-gap-2 u-mt-2 u-text-10px u-text-accent-emerald">
                <TrendingUp className="u-w-3 u-h-3" />
                <span>Top 15% of Class</span>
            </div>
        </motion.div>

        <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card summary-tile"
        >
            <div className="summary-value u-text-primary-accent">{completedCount} / {grades.length}</div>
            <div className="summary-label">Subjects Completed</div>
            <div className="u-flex-center u-gap-2 u-mt-2 u-text-10px u-text-slate-500">
                <CheckCircle className="u-w-3 u-h-3" />
                <span>Records Synchronized</span>
            </div>
        </motion.div>

        <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="glass-card summary-tile"
        >
            <div className="summary-value u-text-accent-gold">2026</div>
            <div className="summary-label">Academic Year</div>
            <div className="u-flex-center u-gap-2 u-mt-2 u-text-10px u-text-slate-500">
                <Clock className="u-w-3 u-h-3" />
                <span>Third Term Active</span>
            </div>
        </motion.div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel u-overflow-hidden"
      >
        <div className="table-overflow">
          <table className="premium-grades-table">
            <thead>
              <tr>
                <th>Subject Name</th>
                <th>Total Score</th>
                <th>Grade</th>
                <th>Remark</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredGrades.map((grade, idx) => (
                <tr key={idx}>
                  <td>
                    <div className="u-flex u-items-center u-gap-3">
                        <div className="u-w-8 u-h-8 u-rounded-lg u-bg-slate-800 u-flex-center">
                            <BarChart2 className="u-w-4 u-h-4 u-text-primary-accent" />
                        </div>
                        <span className="u-font-bold u-text-lg">{grade.subject}</span>
                    </div>
                  </td>
                  <td>
                    <span className="score-text-large">{grade.score !== null ? grade.score : '--'}</span>
                    <span className="u-text-xs u-text-slate-500 u-ml-1">/ 100</span>
                  </td>
                  <td>
                    <span className="u-font-black u-text-xl u-text-white">{grade.grade}</span>
                  </td>
                  <td>
                    <span className={`grade-pill ${getPillClass(grade.remark)}`}>
                        <Award className="u-w-3.5 u-h-3.5" />
                        {grade.remark}
                    </span>
                  </td>
                  <td>
                    <div className="u-flex u-items-center u-gap-2">
                        <div className={`status-dot ${grade.is_complete ? 'complete' : 'pending'}`}></div>
                        <span className="u-text-xs u-font-bold u-text-slate-400 u-uppercase">{grade.status}</span>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredGrades.length === 0 && (
                <tr>
                  <td colSpan="5" className="u-text-center u-py-20 u-text-slate-500">
                    No matching grade records found for your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}

