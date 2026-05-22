import React, { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import {
  TrendingUp,
  Award,
  Target,
  BookOpen,
  Loader2,
  Users,
  User,
  AlertCircle
} from 'lucide-react';
import examApi from '../../api/admin/exams';

export default function MockStudentProgress() {
  const [forms, setForms] = useState([]);
  const [selectedForm, setSelectedForm] = useState('');
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [analytics, setAnalytics] = useState(null);
  
  const [loadingForms, setLoadingForms] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [error, setError] = useState(null);
  
  const [selectedSubject, setSelectedSubject] = useState('');

  // 1. Fetch Forms on Mount
  useEffect(() => {
    const fetchForms = async () => {
      try {
        setLoadingForms(true);
        const { getForms } = await import('../../api/admin/academics');
        const formRes = await getForms();
        const formsList = Array.isArray(formRes) ? formRes : (formRes.results || []);
        setForms(formsList);
        if (formsList.length > 0) {
          setSelectedForm(formsList[0].id);
        }
      } catch (err) {
        console.error("Failed to load forms:", err);
        setError("Could not load class forms.");
      } finally {
        setLoadingForms(false);
      }
    };
    fetchForms();
  }, []);

  // 2. Fetch Students when Class (Form) changes
  useEffect(() => {
    if (!selectedForm) {
      setStudents([]);
      setSelectedStudent('');
      setAnalytics(null);
      return;
    }

    const fetchStudents = async () => {
      try {
        setLoadingStudents(true);
        setSelectedStudent('');
        setAnalytics(null);
        setError(null);
        
        const res = await examApi.getStudentsByForm(selectedForm);
        const enrollments = Array.isArray(res) ? res : (res.results || []);
        
        // Sort students alphabetically by name
        const sorted = [...enrollments].sort((a, b) => 
          (a.student_name || '').localeCompare(b.student_name || '')
        );
        
        setStudents(sorted);
        if (sorted.length > 0) {
          setSelectedStudent(sorted[0].student); // student field is the StudentProfile ID
        }
      } catch (err) {
        console.error("Failed to load students:", err);
        setError("Could not fetch students for this class.");
      } finally {
        setLoadingStudents(false);
      }
    };

    fetchStudents();
  }, [selectedForm]);

  // 3. Fetch Analytics when Student changes
  useEffect(() => {
    if (!selectedStudent) {
      setAnalytics(null);
      return;
    }

    const fetchStudentAnalytics = async () => {
      try {
        setLoadingAnalytics(true);
        setError(null);
        const res = await examApi.getStudentMockAnalytics(selectedStudent);
        setAnalytics(res);
        
        // Set initial selected subject to General Overview
        if (res.subjects && res.subjects.length > 0) {
          setSelectedSubject('overview');
        } else {
          setSelectedSubject('');
        }
      } catch (err) {
        console.error("Failed to load student mock analytics:", err);
        setError("Could not retrieve mock exam results for this student.");
      } finally {
        setLoadingAnalytics(false);
      }
    };

    fetchStudentAnalytics();
  }, [selectedStudent]);

  if (loadingForms) {
    return (
      <div className="admin-loading">
        <Loader2 className="spinner" size={40} />
        <p>Loading Class Forms...</p>
      </div>
    );
  }

  // Generate Table Column headers (Distinct sorted Mock sessions in chronological/entry order)
  const getMockList = () => {
    if (!analytics || !analytics.performance) return [];
    const mocks = new Map(); // Use Map to preserve uniqueness and first-seen ordering
    
    Object.values(analytics.performance).forEach(records => {
      records.forEach(rec => {
        if (!mocks.has(rec.mock_id)) {
          mocks.set(rec.mock_id, { id: rec.mock_id, name: rec.mock_name, date: rec.date });
        }
      });
    });

    return Array.from(mocks.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  };

  const mockList = getMockList();

  // Compute data for General Overview when selected
  const getOverviewData = () => {
    if (!analytics || !analytics.performance) return { trend: [], comparison: [], matrix: [] };

    // 1. Overall mock-by-mock averages (Student vs Class)
    const trend = mockList.map(mock => {
      let studentSum = 0;
      let studentCount = 0;
      let classSum = 0;
      let classCount = 0;

      Object.values(analytics.performance).forEach(records => {
        const result = records.find(r => r.mock_id === mock.id);
        if (result) {
          if (result.score !== null && result.score !== undefined) {
            studentSum += result.score;
            studentCount++;
          }
          if (result.class_average !== null && result.class_average !== undefined) {
            classSum += result.class_average;
            classCount++;
          }
        }
      });

      return {
        mock_name: mock.name,
        score: studentCount > 0 ? parseFloat((studentSum / studentCount).toFixed(1)) : null,
        class_average: classCount > 0 ? parseFloat((classSum / classCount).toFixed(1)) : null
      };
    });

    // 2. Subject comparison (Student average vs Class average per subject)
    const comparison = Object.keys(analytics.performance).map(subject => {
      const records = analytics.performance[subject];
      
      const studentScores = records.map(r => r.score).filter(s => s !== null && s !== undefined);
      const classAverages = records.map(r => r.class_average).filter(ca => ca !== null && ca !== undefined);

      const studentAvg = studentScores.length > 0 ? studentScores.reduce((a, b) => a + b, 0) / studentScores.length : 0;
      const classAvg = classAverages.length > 0 ? classAverages.reduce((a, b) => a + b, 0) / classAverages.length : 0;

      return {
        name: subject,
        "Student Score": parseFloat(studentAvg.toFixed(1)),
        "Class Average": parseFloat(classAvg.toFixed(1))
      };
    });

    // 3. Subject-by-Subject mock performance trajectory (Visualizer for Subject Breakdown Matrix)
    const matrix = mockList.map(mock => {
      const dataPoint = {
        mock_name: mock.name
      };

      Object.keys(analytics.performance).forEach(subject => {
        const records = analytics.performance[subject];
        const result = records.find(r => r.mock_id === mock.id);
        if (result && result.score !== null && result.score !== undefined) {
          dataPoint[subject] = result.score;
        }
      });

      return dataPoint;
    });

    return { trend, comparison, matrix };
  };

  const { trend: overviewTrend, comparison: subjectComparisonData, matrix: matrixTrend } = getOverviewData();

  return (
    <div className="analytics-breathe-container">
      {/* Target Selectors Panel */}
      <div className="analytics-top-bar premium-glass mgb-xl" style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', padding: '1.5rem 2rem', alignItems: 'center' }}>
        <div className="selector-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'rgba(255,255,255,0.6)', fontWeight: 600, fontSize: '0.9rem' }}>
            <Users size={16} /> Target Class:
          </label>
          <select
            className="premium-select"
            value={selectedForm || ''}
            onChange={e => setSelectedForm(e.target.value)}
            style={{ width: '220px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '0.75rem 1rem', color: '#fff', outline: 'none' }}
          >
            <option value="">Select Class...</option>
            {forms.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>

        <div className="selector-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'rgba(255,255,255,0.6)', fontWeight: 600, fontSize: '0.9rem' }}>
            <User size={16} /> Select Student:
          </label>
          <select
            className="premium-select"
            value={selectedStudent || ''}
            onChange={e => setSelectedStudent(e.target.value)}
            disabled={!selectedForm || loadingStudents}
            style={{ width: '280px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', padding: '0.75rem 1rem', color: '#fff', outline: 'none' }}
          >
            {loadingStudents ? (
              <option value="">Loading students...</option>
            ) : students.length === 0 ? (
              <option value="">No students in this class</option>
            ) : (
              students.map(s => (
                <option key={s.student} value={s.student}>
                  {s.student_name} ({s.admission_number})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {error && (
        <div className="premium-glass" style={{ padding: '1.5rem', borderRadius: '16px', border: '1px solid rgba(239, 68, 68, 0.2)', background: 'rgba(239, 68, 68, 0.05)', display: 'flex', alignItems: 'center', gap: '1rem', color: '#fca5a5', marginBottom: '2rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {loadingAnalytics ? (
        <div className="admin-loading" style={{ height: '300px' }}>
          <Loader2 className="spinner" size={32} />
          <p>Compiling historical reports...</p>
        </div>
      ) : !analytics || analytics.total_mocks === 0 ? (
        <div className="empty-state premium-glass" style={{ padding: '4rem 2rem', borderRadius: '24px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.05)' }}>
          <BookOpen size={64} style={{ color: 'rgba(255,255,255,0.2)', marginBottom: '1.5rem' }} />
          <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#fff', margin: '0 0 0.5rem 0' }}>No Mock Records Found</h3>
          <p style={{ color: 'rgba(255,255,255,0.5)', maxWidth: '450px', margin: '0 auto' }}>
            There are no mock results imported or available for the selected student.
          </p>
        </div>
      ) : (
        <div className="analytics-content-grid" style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* Summary Metric Cards */}
          <div className="stats-grid-mini" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }}>
            <div className="mini-stat-card premium-glass">
              <div className="s-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <TrendingUp size={14} style={{ color: '#818cf8' }} /> Overall Average
              </div>
              <div className="s-value" style={{ textShadow: '0 0 15px rgba(99,102,241,0.2)' }}>
                {analytics.overall_average}%
              </div>
            </div>

            <div className="mini-stat-card premium-glass">
              <div className="s-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BookOpen size={14} style={{ color: '#c084fc' }} /> Mock Sessions
              </div>
              <div className="s-value">
                {analytics.total_mocks}
              </div>
            </div>

            <div className="mini-stat-card premium-glass">
              <div className="s-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Award size={14} style={{ color: '#34d399' }} /> Best Subject
              </div>
              <div className="s-value" style={{ fontSize: '1.4rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingTop: '0.5rem' }}>
                {analytics.best_subject}
              </div>
            </div>

            <div className="mini-stat-card premium-glass">
              <div className="s-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Target size={14} style={{ color: '#f87171' }} /> Needs Attention
              </div>
              <div className="s-value" style={{ fontSize: '1.4rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingTop: '0.5rem', color: '#fca5a5' }}>
                {analytics.weakest_subject}
              </div>
            </div>
          </div>

          {/* Line Chart Section */}
          <div className="chart-section-premium premium-glass" style={{ padding: '2rem', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.08)', background: 'linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%)' }}>
            <div className="chart-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff', margin: 0 }}>
                  {selectedSubject === 'overview' ? 'Overall Mock Performance Analytics' : 'Subject Performance Trajectory'}
                </h3>
                <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                  {selectedSubject === 'overview' 
                    ? "Interactive visual interpretations of student mock performance across subjects and timeline." 
                    : "Comparing student marks against peer averages across mock sessions."}
                </p>
              </div>

              {/* Subject Selection Pill Buttons */}
              <div className="subject-pills" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setSelectedSubject('overview')}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: selectedSubject === 'overview' ? '#6366f1' : 'rgba(255,255,255,0.1)',
                    background: selectedSubject === 'overview' ? '#6366f1' : 'rgba(255,255,255,0.02)',
                    color: selectedSubject === 'overview' ? '#fff' : 'rgba(255,255,255,0.6)',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  General Overview
                </button>
                {analytics.subjects.map(sub => (
                  <button
                    key={sub}
                    onClick={() => setSelectedSubject(sub)}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: '10px',
                      border: '1px solid',
                      borderColor: selectedSubject === sub ? '#6366f1' : 'rgba(255,255,255,0.1)',
                      background: selectedSubject === sub ? '#6366f1' : 'rgba(255,255,255,0.02)',
                      color: selectedSubject === sub ? '#fff' : 'rgba(255,255,255,0.6)',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            {/* Recharts Container */}
            {selectedSubject === 'overview' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(450px, 100%), 1fr))', gap: '2rem' }}>
                {/* Line Chart: Subject Trajectory Matrix (The visual representation of the table) */}
                <div style={{ background: 'rgba(255,255,255,0.02)', padding: '1.5rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.04)' }}>
                  <h4 style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <BookOpen size={16} style={{ color: '#06b6d4' }} /> Subject Performance Matrix Trajectory
                  </h4>
                  <div style={{ width: '100%', height: 320 }}>
                    <ResponsiveContainer>
                      <LineChart
                        data={matrixTrend}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis 
                          dataKey="mock_name" 
                          stroke="rgba(255,255,255,0.4)" 
                          style={{ fontSize: '0.7rem', fontWeight: 500 }}
                        />
                        <YAxis 
                          domain={[0, 100]} 
                          stroke="rgba(255,255,255,0.4)" 
                          style={{ fontSize: '0.7rem', fontWeight: 500 }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: 'rgba(15, 23, 42, 0.95)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '16px',
                            backdropFilter: 'blur(10px)',
                            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
                            padding: '1rem'
                          }}
                          labelStyle={{ color: '#fff', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.25rem' }}
                          itemStyle={{ fontSize: '0.8rem' }}
                        />
                        <Legend 
                          verticalAlign="top" 
                          height={32} 
                          wrapperStyle={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', fontWeight: 600 }}
                        />
                        {analytics.subjects.map((subject, idx) => {
                          const subjectColors = [
                            '#8b5cf6', // Violet
                            '#06b6d4', // Cyan
                            '#f59e0b', // Amber
                            '#ec4899', // Pink
                            '#10b981', // Emerald
                            '#3b82f6', // Blue
                            '#f43f5e', // Rose
                            '#84cc16', // Lime
                            '#14b8a6', // Teal
                            '#a855f7'  // Purple
                          ];
                          return (
                            <Line
                              key={subject}
                              type="monotone"
                              name={subject}
                              dataKey={subject}
                              stroke={subjectColors[idx % subjectColors.length]}
                              strokeWidth={3}
                              connectNulls={true}
                              activeDot={{ r: 6 }}
                            />
                          );
                        })}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Line Chart: Overall Progress */}
                <div style={{ background: 'rgba(255,255,255,0.02)', padding: '1.5rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.04)' }}>
                  <h4 style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <TrendingUp size={16} style={{ color: '#818cf8' }} /> Overall Progress Trend
                  </h4>
                  <div style={{ width: '100%', height: 320 }}>
                    <ResponsiveContainer>
                      <LineChart
                        data={overviewTrend}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis 
                          dataKey="mock_name" 
                          stroke="rgba(255,255,255,0.4)" 
                          style={{ fontSize: '0.7rem', fontWeight: 500 }}
                        />
                        <YAxis 
                          domain={[0, 100]} 
                          stroke="rgba(255,255,255,0.4)" 
                          style={{ fontSize: '0.7rem', fontWeight: 500 }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: 'rgba(15, 23, 42, 0.95)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '16px',
                            backdropFilter: 'blur(10px)',
                            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
                            padding: '1rem'
                          }}
                          labelStyle={{ color: '#fff', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.25rem' }}
                          itemStyle={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.8rem' }}
                        />
                        <Legend 
                          verticalAlign="top" 
                          height={32} 
                          wrapperStyle={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', fontWeight: 600 }}
                        />
                        <Line
                          type="monotone"
                          name="Student Avg"
                          dataKey="score"
                          stroke="#8b5cf6"
                          strokeWidth={3}
                          activeDot={{ r: 8, stroke: '#8b5cf6', strokeWidth: 2 }}
                        />
                        <Line
                          type="monotone"
                          name="Class Avg"
                          dataKey="class_average"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          activeDot={{ r: 6 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            ) : selectedSubject && analytics.performance[selectedSubject] ? (
              <div style={{ width: '100%', height: 350 }}>
                <ResponsiveContainer>
                  <LineChart
                    data={analytics.performance[selectedSubject]}
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis 
                      dataKey="mock_name" 
                      stroke="rgba(255,255,255,0.4)" 
                      style={{ fontSize: '0.75rem', fontWeight: 500 }}
                    />
                    <YAxis 
                      domain={[0, 100]} 
                      stroke="rgba(255,255,255,0.4)" 
                      style={{ fontSize: '0.75rem', fontWeight: 500 }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'rgba(15, 23, 42, 0.95)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        borderRadius: '16px',
                        backdropFilter: 'blur(10px)',
                        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
                        padding: '1.25rem'
                      }}
                      labelStyle={{ color: '#fff', fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.5rem' }}
                      itemStyle={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.85rem' }}
                    />
                    <Legend 
                      verticalAlign="top" 
                      height={36} 
                      wrapperStyle={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.85rem', fontWeight: 600 }}
                    />
                    <Line
                      type="monotone"
                      name="Student Score"
                      dataKey="score"
                      stroke="#8b5cf6"
                      strokeWidth={3}
                      activeDot={{ r: 8, stroke: '#8b5cf6', strokeWidth: 2 }}
                    />
                    <Line
                      type="monotone"
                      name="Class Average"
                      dataKey="class_average"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={{ height: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.3)' }}>
                No trajectory records for this subject.
              </div>
            )}
          </div>

          {/* Subject Breakdown Matrix Grid */}
          <div className="table-section-premium premium-glass" style={{ padding: '2rem', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff', margin: 0 }}>Subject Breakdown Matrix</h3>
              <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                Complete scorecard across all recorded mock assessments.
              </p>
            </div>

            <div className="preview-table-wrapper" style={{ overflowX: 'auto' }}>
              <table className="preview-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: '200px' }}>Subject</th>
                    {mockList.map(mock => (
                      <th key={mock.id} style={{ textAlign: 'center' }}>
                        <div>{mock.name}</div>
                        <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.3)', textTransform: 'none', marginTop: '2px' }}>
                          {mock.date ? new Date(mock.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : ''}
                        </div>
                      </th>
                    ))}
                    <th style={{ textAlign: 'center', color: '#818cf8', fontWeight: 800 }}>Subject Avg</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(analytics.performance).map(subject => {
                    const records = analytics.performance[subject];
                    
                    // Calculate individual average for this subject
                    const scores = records.map(r => r.score);
                    const subjectAvg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '0.0';

                    return (
                      <tr key={subject}>
                        <td style={{ fontWeight: 700, color: '#fff' }}>{subject}</td>
                        {mockList.map(mock => {
                          const result = records.find(r => r.mock_id === mock.id);
                          return (
                            <td key={mock.id} style={{ textAlign: 'center' }}>
                              {result ? (
                                <div>
                                  <span style={{ fontWeight: 700, color: '#fff', fontSize: '1.05rem' }}>{result.score}%</span>
                                  <span 
                                    style={{ 
                                      marginLeft: '0.4rem', 
                                      fontSize: '0.8rem', 
                                      color: result.grade === '9' || result.grade === 'F9' ? '#fca5a5' : '#a5b4fc',
                                      background: 'rgba(255,255,255,0.05)',
                                      padding: '2px 6px',
                                      borderRadius: '6px',
                                      fontWeight: 800
                                    }}
                                  >
                                    G{result.grade}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ color: 'rgba(255,255,255,0.15)' }}>—</span>
                              )}
                            </td>
                          );
                        })}
                        <td style={{ textAlign: 'center', fontWeight: 800, color: '#a5b4fc' }}>
                          <span style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.2)', padding: '0.35rem 0.75rem', borderRadius: '10px' }}>
                            {subjectAvg}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
