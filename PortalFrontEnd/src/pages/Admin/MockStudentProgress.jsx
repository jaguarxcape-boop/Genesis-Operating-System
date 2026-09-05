import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend 
} from 'recharts';
import {
  GraduationCap,
  BarChart3,
  TrendingUp,
  Award,
  Target,
  BookOpen,
  Loader2,
  Users,
  User,
  MessageSquare,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Phone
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

  const [isLightMode, setIsLightMode] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'light';
    }
    return false;
  });

  useEffect(() => {
    const checkTheme = () => {
      setIsLightMode(document.documentElement.getAttribute('data-theme') === 'light');
    };
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  const chartAxisStroke = isLightMode ? '#64748b' : 'rgba(255, 255, 255, 0.4)';
  const chartGridStroke = isLightMode ? 'rgba(203, 213, 225, 0.6)' : 'rgba(255, 255, 255, 0.05)';
  const chartTextColor = isLightMode ? '#0f172a' : '#ffffff';
  const chartLabelColor = isLightMode ? '#475569' : 'rgba(255, 255, 255, 0.5)';
  const tooltipBg = isLightMode ? '#ffffff' : '#1a1b1e';
  const tooltipBorder = isLightMode ? '#cbd5e1' : 'rgba(255, 255, 255, 0.1)';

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

  const handleSendGuardianNotice = () => {
    if (!analytics) return;
    const phone = analytics.guardian_phone?.replace(/[^0-9+]/g, '');
    const studentName = analytics.student_name;
    const agg = analytics.aggregate_best6 !== null ? `Aggregate ${analytics.aggregate_best6}` : 'Pending';
    const tier = analytics.readiness_tier || 'N/A';
    
    // Collect core status
    const coreSummaries = Object.entries(analytics.core_gatekeeper || {})
      .map(([sub, info]) => `${sub}: ${info.score}% (Grade ${info.stanine})`)
      .join(', ');

    const topIntervention = analytics.interventions?.[0]?.description || 'Student is working towards optimal external exam performance.';

    const message = `*MOCK EXAMINATION DIAGNOSTIC REPORT*\n\nStudent: *${studentName}* (${analytics.admission_number})\nOverall Average: *${analytics.overall_average}%*\nProjected Best 6: *${agg}* (${tier})\n\n*Core Subjects Status:*\n${coreSummaries || 'Completed'}\n\n*Academic Recommendation:*\n${topIntervention}\n\nGenesis OS Academic Portal`;

    if (phone) {
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
    } else {
      window.prompt("Guardian phone number is missing in profile. You can copy the message text below:", message);
    }
  };

  return (
    <div className="analytics-breathe-container">
      {/* Target Selectors Panel */}
      <div className="student-progress-nav-bar premium-glass mgb-xl">
        <div className="student-nav-left">
          <div className="nav-icon-badge">
            <GraduationCap size={22} />
          </div>
          <div>
            <h3>Student Performance Dossier</h3>
            <p>Select target class and student to inspect academic readiness and diagnostic trends</p>
          </div>
        </div>

        <div className="student-nav-controls">
          <div className="student-select-field">
            <label><Users size={15} /> Class:</label>
            <select
              className="premium-select"
              value={selectedForm || ''}
              onChange={e => setSelectedForm(e.target.value)}
            >
              <option value="">Select Class...</option>
              {forms.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>

          <div className="student-select-field">
            <label><User size={15} /> Student:</label>
            <select
              className="premium-select"
              value={selectedStudent || ''}
              onChange={e => setSelectedStudent(e.target.value)}
              disabled={!selectedForm || loadingStudents}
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
        <div className="empty-state premium-glass" style={{ padding: '4rem 2rem', borderRadius: '24px', textAlign: 'center' }}>
          <BookOpen size={64} style={{ color: 'var(--color-text-muted, #64748b)', opacity: 0.5, marginBottom: '1.5rem' }} />
          <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-text-primary, #0f172a)', margin: '0 0 0.5rem 0' }}>No Mock Records Found</h3>
          <p style={{ color: 'var(--color-text-muted, #64748b)', maxWidth: '450px', margin: '0 auto' }}>
            There are no mock results imported or available for the selected student.
          </p>
        </div>
      ) : (
        <div className="analytics-content-grid" style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          
          {/* ---------------------------------------------------------------- */}
          {/* BECE / WASSCE EXAMINATION READINESS & AGGREGATE HUB */}
          {/* ---------------------------------------------------------------- */}
          <div className="aggregate-readiness-banner premium-glass">
            {/* Column 1: Student Profile & Identity */}
            <div className="readiness-profile-col">
              <div className="tier-tag-pill">
                <span>{analytics.readiness_tier}</span>
              </div>
              <h3 className="student-profile-name">{analytics.student_name}</h3>
              <p className="admission-meta">
                Admission ID: <code>{analytics.admission_number}</code> &middot; {analytics.total_mocks} Mock Exam(s) Taken
              </p>
            </div>

            {/* Column 2: Performance Summary Tiles */}
            <div className="readiness-kpi-grid">
              <div className="readiness-kpi-card">
                <span className="kpi-label">Overall Average</span>
                <span className="kpi-val primary">{analytics.overall_average}%</span>
              </div>
              <div className="readiness-kpi-card best">
                <span className="kpi-label">Best Subject</span>
                <span className="kpi-val emerald" title={analytics.best_subject}>{analytics.best_subject}</span>
              </div>
              <div className="readiness-kpi-card focus">
                <span className="kpi-label">Needs Attention</span>
                <span className="kpi-val rose" title={analytics.weakest_subject}>{analytics.weakest_subject}</span>
              </div>
              <div className="readiness-kpi-card status">
                <span className="kpi-label">Placement Status</span>
                <span className="kpi-val muted">{analytics.readiness_tier?.split('(')[0]?.trim() || 'Assessing'}</span>
              </div>
            </div>

            {/* Column 3: Projected Outcome & Action Hub */}
            <div className="readiness-action-col">
              <div className="aggregate-gauge-box">
                <span className="gauge-label">PROJECTED BEST 6</span>
                <div className="gauge-value">
                  {analytics.aggregate_best6 !== null ? analytics.aggregate_best6 : '—'}
                </div>
                <span className="gauge-sub">Aggregate Score (1–9 Stanines)</span>
              </div>

              <button 
                type="button" 
                className="btn-guardian-alert"
                onClick={handleSendGuardianNotice}
                title="Send WhatsApp performance notice to guardian"
              >
                <MessageSquare size={16} />
                <span>Notify Guardian via WhatsApp</span>
              </button>
              {analytics.guardian_phone ? (
                <span className="guardian-subtext">
                  <Phone size={12} /> Contact: {analytics.guardian_phone} ({analytics.guardian_name})
                </span>
              ) : (
                <span className="guardian-subtext text-warning">
                  No guardian phone registered
                </span>
              )}
            </div>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* CORE SUBJECTS QUALIFYING STATUS */}
          {/* ---------------------------------------------------------------- */}
          <div className="core-matrix-section">
            <div className="section-header-compact">
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-text-primary, #0f172a)' }}>
                Core Subjects Qualifying Status
              </h4>
              <p className="text-dim text-xs" style={{ margin: '0.25rem 0 0 0', color: 'var(--color-text-muted, #64748b)' }}>
                Students require Grade 1 to 6 (Credit or better) in all four core subjects for senior high school placement.
              </p>
            </div>

            <div className="core-grid-cards mgt-md">
              {Object.entries(analytics.core_gatekeeper || {}).length > 0 ? (
                Object.entries(analytics.core_gatekeeper).map(([subName, info]) => {
                  const vel = analytics.velocity_indicators?.[subName] || { delta: 0, status: 'Baseline' };
                  const statusKey = (info.status || '').toLowerCase().replace(/\s+/g, '-');

                  return (
                    <div key={subName} className="core-card premium-glass">
                      <div className="core-card-top">
                        <span className="core-sub-title">{subName}</span>
                        <span className={`core-status-pill ${statusKey}`}>
                          {info.status}
                        </span>
                      </div>

                      <div className="core-card-body">
                        <div className="stanine-display">
                          <span className="stanine-number">Grade {info.stanine}</span>
                          <span className="raw-score-sub">Score: {info.score}%</span>
                        </div>

                        {analytics.total_mocks > 1 && vel.status !== 'Baseline' && (
                          <div className="velocity-badge">
                            {vel.status === 'Surging' && (
                              <span className="vel-pill surging">
                                <ArrowUpRight size={14} /> +{vel.delta}%
                              </span>
                            )}
                            {vel.status === 'Backsliding' && (
                              <span className="vel-pill backsliding">
                                <ArrowDownRight size={14} /> {vel.delta}%
                              </span>
                            )}
                            {vel.status === 'Steady' && (
                              <span className="vel-pill steady">
                                <Minus size={14} /> Steady
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="empty-core-notice premium-glass p-4 text-center">
                  <p className="text-dim" style={{ margin: 0 }}>Core subjects data will appear once mock exams include English, Mathematics, Science, or Social Studies.</p>
                </div>
              )}
            </div>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* ACADEMIC SUPPORT & TEACHER RECOMMENDATIONS */}
          {/* ---------------------------------------------------------------- */}
          {analytics.interventions?.length > 0 && (
            <div className="prescriptions-section">
              <div className="section-header-compact">
                <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-text-primary, #0f172a)' }}>
                  Academic Support &amp; Teacher Recommendations
                </h4>
                <p className="text-dim text-xs" style={{ margin: '0.25rem 0 0 0', color: 'var(--color-text-muted, #64748b)' }}>
                  Actionable focus areas and suggested interventions to guide revision before the final examination
                </p>
              </div>

              <div className="prescriptions-grid mgt-md">
                {analytics.interventions.map((item, idx) => (
                  <div key={idx} className={`prescription-card premium-glass sev-${item.severity}`}>
                    <div className="presc-header">
                      <span className={`presc-badge sev-${item.severity}`}>
                        {item.severity === 'high' ? 'High Priority' : item.severity === 'medium' ? 'Review Needed' : 'Good Progress'}
                      </span>
                      <strong>{item.title}</strong>
                    </div>
                    <p className="presc-desc">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Line Chart Section */}
          <div className="chart-section-premium premium-glass" style={{ padding: '2rem', borderRadius: '24px' }}>
            <div className="chart-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-primary, #0f172a)', margin: 0 }}>
                  {selectedSubject === 'overview' ? 'Overall Mock Performance Analytics' : 'Subject Performance Trajectory'}
                </h3>
                <p style={{ color: 'var(--color-text-muted, #64748b)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                  {selectedSubject === 'overview' 
                    ? "Interactive visual interpretations of student mock performance across subjects and timeline." 
                    : "Comparing student marks against peer averages across mock sessions."}
                </p>
              </div>

              {/* Subject Selection Pill Buttons */}
              <div className="subject-pills" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  className={`pill ${selectedSubject === 'overview' ? 'active' : ''}`}
                  onClick={() => setSelectedSubject('overview')}
                >
                  General Overview
                </button>
                {analytics.subjects.map(sub => (
                  <button
                    key={sub}
                    className={`pill ${selectedSubject === sub ? 'active' : ''}`}
                    onClick={() => setSelectedSubject(sub)}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            {/* Recharts Container */}
            {selectedSubject === 'overview' ? (
              mockList.length <= 1 ? (
                /* =========================================================================
                   SINGLE-MOCK DIAGNOSTIC VIEW (Subject Mastery Benchmark Bar Chart)
                   ========================================================================= */
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(450px, 100%), 1fr))', gap: '2rem' }}>
                  {/* Chart 1: Subject Mastery Benchmark Bar Chart */}
                  <div className="chart-sub-card premium-glass" style={{ padding: '1.5rem', borderRadius: '18px' }}>
                    <h4 style={{ color: 'var(--color-text-primary, #0f172a)', fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <BarChart3 size={16} style={{ color: '#2563eb' }} /> Subject Benchmark (Student vs Class Average)
                    </h4>
                    <div style={{ width: '100%', height: 320 }}>
                      <ResponsiveContainer>
                        <BarChart
                          data={subjectComparisonData}
                          margin={{ top: 10, right: 10, left: -20, bottom: 45 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                          <XAxis 
                            dataKey="name" 
                            stroke={chartAxisStroke} 
                            interval={0}
                            angle={-25}
                            textAnchor="end"
                            tick={{ fill: chartTextColor }}
                            style={{ fontSize: '0.68rem', fontWeight: 600 }}
                          />
                          <YAxis 
                            domain={[0, 100]} 
                            stroke={chartAxisStroke} 
                            tick={{ fill: chartTextColor }}
                            style={{ fontSize: '0.7rem', fontWeight: 500 }}
                          />
                          <Tooltip
                            contentStyle={{
                              background: tooltipBg,
                              border: `1px solid ${tooltipBorder}`,
                              borderRadius: '16px',
                              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.15)',
                              padding: '1rem',
                              color: chartTextColor
                            }}
                            labelStyle={{ color: chartTextColor, fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.25rem' }}
                            itemStyle={{ fontSize: '0.8rem', color: chartLabelColor }}
                          />
                          <Legend 
                            verticalAlign="top" 
                            height={32} 
                            wrapperStyle={{ color: chartTextColor, fontSize: '0.8rem', fontWeight: 600 }}
                          />
                          <Bar dataKey="Student Score" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="Class Average" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 2: Subject Performance Differentials */}
                  <div className="chart-sub-card premium-glass" style={{ padding: '1.5rem', borderRadius: '18px', display: 'flex', flexDirection: 'column' }}>
                    <h4 style={{ color: 'var(--color-text-primary, #0f172a)', fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Target size={16} style={{ color: '#2563eb' }} /> Subject Performance Differentials (vs Class)
                    </h4>
                    <div style={{ flex: 1, overflowY: 'auto', maxHeight: 320, display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {[...subjectComparisonData]
                        .sort((a, b) => ((b["Student Score"] - b["Class Average"]) - (a["Student Score"] - a["Class Average"])))
                        .map(sub => {
                          const diff = sub["Student Score"] - sub["Class Average"];
                          const isPositive = diff >= 0;
                          return (
                            <div key={sub.name} className="differential-row-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.85rem', borderRadius: '12px' }}>
                              <div>
                                <strong className="differential-sub-name" style={{ fontSize: '0.85rem' }}>{sub.name}</strong>
                                <div className="differential-sub-meta" style={{ fontSize: '0.75rem', marginTop: '2px' }}>
                                  Student: <span>{sub["Student Score"]}%</span> &middot; Class Avg: <span>{sub["Class Average"]}%</span>
                                </div>
                              </div>
                              <div style={{
                                padding: '0.25rem 0.6rem',
                                borderRadius: '8px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                background: isPositive ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: isPositive ? '#059669' : '#dc2626',
                                border: `1px solid ${isPositive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                              }}>
                                {isPositive ? `+${diff.toFixed(1)}%` : `${diff.toFixed(1)}%`}
                              </div>
                            </div>
                          );
                        })
                      }
                    </div>
                  </div>
                </div>
              ) : (
                /* =========================================================================
                   MULTI-MOCK LONGITUDINAL VIEW (Line Chart Trajectory across Mock Sessions)
                   ========================================================================= */
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(450px, 100%), 1fr))', gap: '2rem' }}>
                  {/* Line Chart: Subject Trajectory Matrix */}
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
                              '#8b5cf6', '#06b6d4', '#f59e0b', '#ec4899', '#10b981',
                              '#3b82f6', '#f43f5e', '#84cc16', '#14b8a6', '#a855f7'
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
              )
            ) : selectedSubject && analytics.performance[selectedSubject] ? (
              analytics.performance[selectedSubject].length <= 1 ? (
                /* Single mock view for individual subject: Bar comparison */
                <div style={{ width: '100%', height: 320, background: 'rgba(255,255,255,0.02)', padding: '1.5rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.04)' }}>
                  <h4 style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <BarChart3 size={16} style={{ color: '#06b6d4' }} /> {selectedSubject} Score vs Class Average
                  </h4>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart
                      data={[{
                        name: selectedSubject,
                        "Student Score": analytics.performance[selectedSubject][0]?.score || 0,
                        "Class Average": analytics.performance[selectedSubject][0]?.class_average || 0
                      }]}
                      margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="name" stroke="rgba(255,255,255,0.4)" style={{ fontSize: '0.8rem', fontWeight: 600 }} />
                      <YAxis domain={[0, 100]} stroke="rgba(255,255,255,0.4)" style={{ fontSize: '0.75rem' }} />
                      <Tooltip
                        contentStyle={{
                          background: 'rgba(15, 23, 42, 0.95)',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          borderRadius: '16px',
                          padding: '1rem'
                        }}
                      />
                      <Legend verticalAlign="top" height={36} wrapperStyle={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.85rem' }} />
                      <Bar dataKey="Student Score" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Class Average" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                /* Multi mock trajectory for individual subject */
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
              )
            ) : (
              <div style={{ height: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.3)' }}>
                No trajectory records for this subject.
              </div>
            )}
          </div>

          {/* Subject Breakdown Matrix Grid */}
          <div className="table-section-premium premium-glass" style={{ padding: '2rem', borderRadius: '24px', overflow: 'hidden' }}>
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-primary, #0f172a)', margin: 0 }}>Subject Breakdown Matrix</h3>
              <p style={{ color: 'var(--color-text-muted, #64748b)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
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
                        <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted, #64748b)', textTransform: 'none', marginTop: '2px' }}>
                          {mock.date ? new Date(mock.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : ''}
                        </div>
                      </th>
                    ))}
                    <th style={{ textAlign: 'center', color: '#1a5490', fontWeight: 800 }}>Subject Avg</th>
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
                        <td style={{ fontWeight: 700, color: 'var(--color-text-primary, #0f172a)' }}>{subject}</td>
                        {mockList.map(mock => {
                          const result = records.find(r => r.mock_id === mock.id);
                          return (
                            <td key={mock.id} style={{ textAlign: 'center' }}>
                              {result ? (
                                <div>
                                  <span style={{ fontWeight: 700, color: 'var(--color-text-primary, #0f172a)', fontSize: '1.05rem' }}>{result.score}%</span>
                                  <span 
                                    style={{ 
                                      marginLeft: '0.4rem', 
                                      fontSize: '0.8rem', 
                                      color: result.grade === '9' || result.grade === 'F9' ? '#dc2626' : 'var(--color-primary, #1a5490)',
                                      background: isLightMode ? '#f1f5f9' : 'rgba(255,255,255,0.05)',
                                      border: `1px solid ${isLightMode ? '#e2e8f0' : 'rgba(255,255,255,0.1)'}`,
                                      padding: '2px 6px',
                                      borderRadius: '6px',
                                      fontWeight: 800
                                    }}
                                  >
                                    G{result.grade}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--color-text-muted, #64748b)' }}>—</span>
                              )}
                            </td>
                          );
                        })}
                        <td style={{ textAlign: 'center', fontWeight: 800, color: 'var(--color-primary, #1a5490)' }}>
                          <span style={{ background: isLightMode ? '#f1f5f9' : 'rgba(99, 102, 241, 0.1)', border: `1px solid ${isLightMode ? '#e2e8f0' : 'rgba(99, 102, 241, 0.2)'}`, padding: '0.35rem 0.75rem', borderRadius: '10px' }}>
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
