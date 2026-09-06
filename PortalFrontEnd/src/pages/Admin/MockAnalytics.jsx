import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';
import {
  TrendingUp,
  Target,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  BarChart3,
  Users,
  Trophy,
  Layers,
  ShieldAlert,
  CheckCircle2,
  Award,
  Zap,
  BookOpen,
  Info
} from 'lucide-react';
import examApi from '../../api/admin/exams';
import { useAuthStore } from '../../store/authStore';

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b', '#10b981'];

export default function MockAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedForm, setSelectedForm] = useState(null);
  const [forms, setForms] = useState([]);
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
  const { temporalDetails } = useAuthStore();

  // Track window width for responsive design
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Calculate responsive chart margins
  const getChartMargins = () => {
    if (windowWidth < 480) {
      return { top: 5, right: 30, left: 50, bottom: 5 };
    } else if (windowWidth < 768) {
      return { top: 10, right: 60, left: 90, bottom: 10 };
    } else {
      return { top: 10, right: 80, left: 120, bottom: 10 };
    }
  };

  const getChartFontSize = () => {
    if (windowWidth < 480) return 8;
    if (windowWidth < 768) return 11;
    return 12;
  };

  const getYAxisWidth = () => {
    if (windowWidth < 480) return 48;
    if (windowWidth < 768) return 85;
    return 115;
  };

  const getLineChartMargins = () => {
    if (windowWidth < 480) {
      return { top: 15, right: 15, left: 15, bottom: 30 };
    } else if (windowWidth < 768) {
      return { top: 15, right: 20, left: 20, bottom: 35 };
    } else {
      return { top: 20, right: 30, left: 20, bottom: 40 };
    }
  };

  const getLineChartFontSize = () => {
    if (windowWidth < 480) return 9;
    if (windowWidth < 768) return 10;
    return 12;
  };

  const getChartHeight = () => {
    if (windowWidth < 480) {
      return Math.max(180, overviewData.length * 22);
    } else if (windowWidth < 768) {
      return Math.max(250, overviewData.length * 32);
    } else {
      return Math.max(300, overviewData.length * 40);
    }
  };

  useEffect(() => {
    fetchForms();
  }, [temporalDetails]);

  const fetchForms = async () => {
    try {
      setLoading(true);
      const { getForms } = await import('../../api/admin/academics');
      const formRes = await getForms();
      const formsList = Array.isArray(formRes) ? formRes : (formRes.results || []);
      setForms(formsList);
      if (formsList.length > 0) {
        setSelectedForm(formsList[0].id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedForm) {
      fetchAnalytics(selectedForm);
    }
  }, [selectedForm, temporalDetails]);

  const fetchAnalytics = async (formId) => {
    try {
      setLoading(true);
      const res = await examApi.getMockAnalytics(temporalDetails?.year_id, formId);
      setData(res);
      if (res.subjects && res.subjects.length > 0) {
        setSelectedSubject('overview');
      } else {
        setSelectedSubject(null);
      }
    } catch (err) {
      console.error("Analytics failed:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="admin-loading"><Loader2 className="spinner" size={40} /><p>Calculating insights...</p></div>;

  if (!data || data.subjects.length === 0) {
    return (
      <div className="analytics-breathe-container">
        <div className="analytics-top-bar premium-glass mgb-xl">
          <div className="selector-group">
            <label><Users size={16} /> Target Class:</label>
            <select
              className="premium-select"
              value={selectedForm || ''}
              onChange={e => setSelectedForm(e.target.value)}
              style={{ width: '200px' }}
            >
              {forms.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="empty-state">
          <Target size={64} />
          <h3>No Data to Analyze for this Class</h3>
          <p>Once you upload results for this specific class, trends will appear here.</p>
        </div>
      </div>
    );
  }

  const subjectTrend = selectedSubject !== 'overview' ? (data.trends[selectedSubject] || []) : [];
  const subjectDistribution = selectedSubject !== 'overview' ? (data.distributions[selectedSubject] || []) : [];
  const subjectLeaderboard = selectedSubject !== 'overview' ? (data.leaderboards[selectedSubject] || { top: [], bottom: [] }) : { top: [], bottom: [] };

  // Calculate Overview Data
  const overviewData = data.subjects.map(sub => {
    const trend = data.trends[sub.name] || [];
    const latestAvg = trend.length > 0 ? trend[trend.length - 1].average : 0;
    return {
      name: sub.name,
      average: latestAvg
    };
  }).sort((a, b) => b.average - a.average);

  return (
    <div className="analytics-breathe-container">
      {/* Top Navigation & Selector */}
      <div className="analytics-top-bar premium-glass mgb-xl" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'flex-start' }}>
        <div className="selector-group w-full" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '1rem', width: '100%' }}>
          <label><Users size={16} /> Target Class:</label>
          <select
            className="premium-select"
            value={selectedForm || ''}
            onChange={e => setSelectedForm(e.target.value)}
            style={{ width: '250px' }}
          >
            {forms.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>

        <div className="selector-group">
          <label><Filter size={16} /> Filter by Subject:</label>
          <div className="subject-pills">
            <button
              className={`pill ${selectedSubject === 'overview' ? 'active' : ''}`}
              onClick={() => setSelectedSubject('overview')}
            >
              General Overview
            </button>
            {data.subjects.map(sub => (
              <button
                key={sub.id}
                className={`pill ${selectedSubject === sub.name ? 'active' : ''}`}
                onClick={() => setSelectedSubject(sub.name)}
              >
                {sub.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="analytics-detailed-view">
        {/* Dynamic Context Notice */}
        {data.is_single_mock && (
          <div className="single-mock-banner premium-glass mgb-xl">
            <div className="banner-icon-box">
              <Zap className="text-amber" size={24} />
            </div>
            <div className="banner-content">
              <h4>Single-Mock Diagnostic Mode Active</h4>
              <p>
                1 mock session recorded (<strong>{data.single_mock_diagnostics?.mock_name || 'Latest Mock'}</strong>). Displaying snapshot mastery, score distribution histogram, and at-risk triage. Multi-mock longitudinal trajectory charts will automatically unlock once 2 or more mock exams are conducted for this class.
              </p>
            </div>
          </div>
        )}

        {/* Single Mock Diagnostic Dashboard on Overview tab */}
        {selectedSubject === 'overview' && data.is_single_mock && data.single_mock_diagnostics ? (
          <div className="single-mock-diagnostic-grid mgb-xl">
            {/* Top KPI Cards */}
            <div className="hero-stats mgb-xl">
              <div className="h-stat premium-glass">
                <div className="h-stat-icon-wrapper">
                  <TrendingUp className="stat-icon text-purple" size={24} />
                </div>
                <span className="h-label">Class Overall Average</span>
                <span className="h-value purple">{data.single_mock_diagnostics.overall_average}%</span>
              </div>
              <div className="h-stat premium-glass">
                <div className="h-stat-icon-wrapper">
                  <Users className="stat-icon text-blue" size={24} />
                </div>
                <span className="h-label">Total Graded Records</span>
                <span className="h-value blue">{data.single_mock_diagnostics.total_records}</span>
              </div>
              <div className="h-stat premium-glass">
                <div className="h-stat-icon-wrapper">
                  <ShieldAlert className="stat-icon text-rose" size={24} />
                </div>
                <span className="h-label">At-Risk Students (&lt;50%)</span>
                <span className="h-value rose" style={{ color: '#f87171' }}>{data.single_mock_diagnostics.at_risk_students?.length || 0}</span>
              </div>
            </div>

            {/* Score Distribution Histogram */}
            <div className="big-chart-card premium-glass mgb-xl">
              <div className="card-header-expanded">
                <div className="header-info">
                  <BarChart3 className="text-purple" size={24} />
                  <div>
                    <h3>Performance Band Distribution</h3>
                    <p>Frequency distribution across distinction, credit, pass, and remedial bands</p>
                  </div>
                </div>
              </div>
              <div className="chart-body-wide">
                <ResponsiveContainer width="100%" height={windowWidth < 480 ? 220 : 260}>
                  <BarChart 
                    data={data.single_mock_diagnostics.distribution?.map(item => ({
                      ...item,
                      displayBand: windowWidth < 480 
                        ? item.band.replace(' (80-100%)', ' (80%+)').replace(' (65-79%)', ' (65%+)').replace(' (50-64%)', ' (50%+)').replace(' (<50%)', ' (<50%)')
                        : item.band
                    }))} 
                    margin={{ top: 20, right: 20, left: windowWidth < 480 ? -20 : 10, bottom: windowWidth < 480 ? 25 : 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis 
                      dataKey="displayBand" 
                      stroke="rgba(255,255,255,0.4)" 
                      fontSize={windowWidth < 480 ? 9 : 11}
                      interval={0}
                      angle={windowWidth < 480 ? -12 : 0}
                      textAnchor={windowWidth < 480 ? 'end' : 'middle'}
                    />
                    <YAxis stroke="rgba(255,255,255,0.4)" fontSize={11} allowDecimals={false} />
                    <Tooltip 
                      contentStyle={{ background: '#1a1b1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                      formatter={(val) => [`${val} Students`, 'Total']}
                    />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Subject Mastery & Pass-rate Ranking */}
            <div className="big-chart-card premium-glass mgb-xl">
              <div className="card-header-expanded">
                <div className="header-info">
                  <Award className="text-emerald" size={24} />
                  <div>
                    <h3>Subject Mastery &amp; Pass Rate Matrix</h3>
                    <p>Ranking subjects by class average and percentage achieving passing grade (&ge;50%)</p>
                  </div>
                </div>
              </div>

              {/* Desktop Table View */}
              <div className="desktop-table-view table-responsive p-4">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Subject</th>
                      <th>Class Average</th>
                      <th>Pass Rate (&ge;50%)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.single_mock_diagnostics.subject_mastery?.map((sm, i) => {
                      const isPassing = sm.pass_rate >= 60;
                      return (
                        <tr key={sm.subject}>
                          <td className="row-num">{i + 1}</td>
                          <td><strong>{sm.subject}</strong></td>
                          <td><span className="score-badge">{sm.average}%</span></td>
                          <td>
                            <div className="u-flex u-items-center u-gap-2">
                              <div style={{ width: '120px', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                                <div style={{ width: `${sm.pass_rate}%`, height: '100%', background: isPassing ? '#10b981' : '#f59e0b' }} />
                              </div>
                              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{sm.pass_rate}%</span>
                            </div>
                          </td>
                          <td>
                            <span className={`status-pill ${isPassing ? 'create' : 'update'}`}>
                              {isPassing ? 'Satisfactory' : 'Needs Intervention'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards View */}
              <div className="mobile-cards-view mobile-mastery-cards">
                {data.single_mock_diagnostics.subject_mastery?.map((sm, i) => {
                  const isPassing = sm.pass_rate >= 60;
                  return (
                    <div key={sm.subject} className="mobile-mastery-card premium-glass">
                      <div className="mobile-mastery-top">
                        <span className="mastery-rank-pill">#{i + 1}</span>
                        <span className="mastery-subject-name">{sm.subject}</span>
                        <span className="score-badge">{sm.average}%</span>
                      </div>
                      <div className="mobile-mastery-bottom">
                        <div className="pass-rate-info">
                          <span className="pass-label">Pass Rate:</span>
                          <div className="pass-bar-track">
                            <div className="pass-bar-fill" style={{ width: `${sm.pass_rate}%`, background: isPassing ? '#10b981' : '#f59e0b' }} />
                          </div>
                          <span className="pass-val">{sm.pass_rate}%</span>
                        </div>
                        <span className={`status-pill ${isPassing ? 'create' : 'update'}`}>
                          {isPassing ? 'Satisfactory' : 'Needs Remedial'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* At-Risk Students Triage Table */}
            {data.single_mock_diagnostics.at_risk_students?.length > 0 && (
              <div className="big-chart-card premium-glass mgb-xl" style={{ border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <div className="card-header-expanded">
                  <div className="header-info">
                    <ShieldAlert className="text-rose" size={24} />
                    <div>
                      <h3 style={{ color: '#fca5a5' }}>At-Risk Students Triage</h3>
                      <p>Students with cumulative average below 50% in this mock exam session</p>
                    </div>
                  </div>
                </div>

                {/* Desktop Table View */}
                <div className="desktop-table-view table-responsive p-4">
                  <table className="preview-table">
                    <thead>
                      <tr>
                        <th>Admission No.</th>
                        <th>Student Name</th>
                        <th>Cumulative Score</th>
                        <th>Intervention Priority</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.single_mock_diagnostics.at_risk_students.map(st => (
                        <tr key={st.student_id}>
                          <td><code>{st.admission_number}</code></td>
                          <td><strong>{st.name}</strong></td>
                          <td><span className="score-badge fail">{st.average}%</span></td>
                          <td>
                            <span className="status-pill fail" style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#f87171' }}>
                              Priority Remedial
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View */}
                <div className="mobile-cards-view mobile-at-risk-cards">
                  {data.single_mock_diagnostics.at_risk_students.map(st => (
                    <div key={st.student_id} className="mobile-at-risk-card premium-glass">
                      <div className="at-risk-card-left">
                        <span className="at-risk-name">{st.name}</span>
                        <span className="at-risk-id"><code>{st.admission_number}</code></span>
                      </div>
                      <div className="at-risk-card-right">
                        <span className="score-badge fail">{st.average}%</span>
                        <span className="status-pill fail">Priority Remedial</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : selectedSubject === 'overview' ? (
          <>
            <div className="subject-hero-header mgb-xl">
              <div className="title-block">
                <h1>Class Performance Overview</h1>
                <p>Comparative analysis across all subjects for the {temporalDetails?.year_label} Academic Year</p>
              </div>

              <div className="hero-stats">
                <div className="h-stat premium-glass">
                  <TrendingUp className="stat-icon text-purple" size={32} />
                  <span className="h-label">Global Class Average</span>
                  <span className="h-value purple">
                    {(overviewData.reduce((acc, curr) => acc + curr.average, 0) / (overviewData.length || 1)).toFixed(1)}%
                  </span>
                </div>
                <div className="h-stat premium-glass">
                  <Trophy className="stat-icon text-blue" size={32} />
                  <span className="h-label">Best Performing Subject</span>
                  <span className="h-value blue">{overviewData[0]?.name || 'N/A'}</span>
                </div>
                <div className="h-stat premium-glass">
                  <Layers className="stat-icon text-green" size={32} />
                  <span className="h-label">Tracked Subjects</span>
                  <span className="h-value green">{data.subjects.length}</span>
                </div>
              </div>
            </div>

            <div className="big-chart-card premium-glass mgb-xl">
              <div className="card-header-expanded">
                <div className="header-info">
                  <BarChart3 className="text-purple" size={24} />
                  <div>
                    <h3>Subject Comparison</h3>
                    <p>Average performance scores across the current curriculum</p>
                  </div>
                </div>
              </div>
              <div className="chart-body-wide">
                <ResponsiveContainer width="100%" height={getChartHeight()}>
                  <BarChart 
                    data={overviewData} 
                    layout="vertical"
                    margin={getChartMargins()}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={true} />
                    <XAxis
                      type="number"
                      stroke="rgba(255,255,255,0.3)"
                      fontSize={getChartFontSize() - 1}
                      domain={[0, 100]}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      stroke="rgba(255,255,255,0.3)"
                      fontSize={getChartFontSize()}
                      width={getYAxisWidth()}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                      contentStyle={{ background: '#1a1b1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px' }}
                      labelStyle={{ color: '#ffffff', fontWeight: 600 }}
                      itemStyle={{ color: '#cbd5e1' }}
                      formatter={(value) => `${value}%`}
                    />
                    <Bar 
                      dataKey="average" 
                      fill="#8b5cf6" 
                      radius={[0, 8, 8, 0]}
                      label={{ 
                        position: 'right', 
                        fill: '#ffffff', 
                        formatter: (value) => `${value}%`,
                        fontSize: getChartFontSize() - 1,
                        fontWeight: 600
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>

                {/* Summary Stats */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                  <div className="summary-stat">
                    <span className="stat-label">Top subject</span>
                    <span className="stat-value">{overviewData[0]?.average || 0}%</span>
                  </div>
                  <div className="summary-stat">
                    <span className="stat-label">Needs focus</span>
                    <span className="stat-value">{overviewData[overviewData.length - 1]?.average || 0}%</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="subject-hero-header mgb-xl">
              <div className="title-block">
                <h1>{selectedSubject}</h1>
                <div className="u-flex u-items-center u-gap-2">
                  <p>Comprehensive performance tracking for the {temporalDetails?.year_label} Academic Year</p>
                  {subjectLeaderboard.mock_name && (
                    <span className="premium-badge-sm u-ml-2">
                      Analyzing: {subjectLeaderboard.mock_name}
                    </span>
                  )}
                </div>
              </div>

              <div className="hero-stats">
                <div className="h-stat premium-glass">
                  <TrendingUp className="stat-icon text-purple" size={32} />
                  <span className="h-label">Class Average</span>
                  <span className="h-value purple">{subjectTrend[subjectTrend.length - 1]?.average || 0}%</span>
                </div>
                <div className="h-stat premium-glass">
                  <Trophy className="stat-icon text-blue" size={32} />
                  <span className="h-label">Highest Score</span>
                  <span className="h-value blue">{subjectLeaderboard.top[0]?.score || 0}%</span>
                </div>
                <div className="h-stat premium-glass">
                  <Layers className="stat-icon text-green" size={32} />
                  <span className="h-label">Total Submissions</span>
                  <span className="h-value green">{subjectTrend.length} Files</span>
                </div>
              </div>
            </div>

            {/* 1. Large Trend Chart - Only show if 2 or more points exist */}
            {subjectTrend.length >= 2 && (
              <div className="big-chart-card premium-glass mgb-xl">
                <div className="card-header-expanded">
                  <div className="header-info">
                    <TrendingUp className="text-purple" size={24} />
                    <div>
                      <h3>Performance Trajectory</h3>
                      <p>Tracking the fluctuation of class averages across all mock files</p>
                    </div>
                  </div>
                </div>
                <div className="chart-body-wide">
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={subjectTrend} margin={getLineChartMargins()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis
                        dataKey="mock_name"
                        stroke="rgba(255,255,255,0.3)"
                        fontSize={getLineChartFontSize()}
                        tickMargin={10}
                        label={{ value: 'Mock Exam Sessions', position: 'insideBottom', offset: windowWidth < 480 ? -15 : -25, fill: 'rgba(255,255,255,0.4)', fontSize: getLineChartFontSize() + 1, fontWeight: 600 }}
                      />
                      <YAxis
                        stroke="rgba(255,255,255,0.3)"
                        fontSize={getLineChartFontSize()}
                        domain={[0, 100]}
                        axisLine={false}
                        label={{ value: 'Score (%)', angle: -90, position: 'insideLeft', offset: -5, fill: 'rgba(255,255,255,0.4)', fontSize: getLineChartFontSize() + 1, fontWeight: 600 }}
                      />
                      <Tooltip
                        contentStyle={{ background: '#1a1b1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px', padding: '15px' }}
                        labelStyle={{ color: '#ffffff', fontWeight: 600 }}
                        itemStyle={{ color: '#cbd5e1' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="average"
                        stroke="#6366f1"
                        strokeWidth={4}
                        dot={{ fill: '#6366f1', strokeWidth: 2, r: 6 }}
                        activeDot={{ r: 8, strokeWidth: 0 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 2. Grade Distribution (Full Width) */}
            <div className="big-chart-card premium-glass mgb-xl">
              <div className="card-header-expanded">
                <div className="header-info">
                  <TrendingUp className="text-blue" size={24} />
                  <div>
                    <h3>Grade Distribution Analysis</h3>
                    <p>Visualizing the spread of student grades in <strong>{subjectLeaderboard.mock_name || 'the most recent session'}</strong></p>
                  </div>
                </div>
              </div>
              <div className="chart-body-wide">
                <ResponsiveContainer width="100%" height={350}>
                  <LineChart data={subjectDistribution} margin={getLineChartMargins()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis
                      dataKey="grade"
                      stroke="rgba(255,255,255,0.3)"
                      fontSize={getLineChartFontSize()}
                      tickMargin={10}
                      label={{ value: 'Grade Awarded', position: 'insideBottom', offset: windowWidth < 480 ? -15 : -25, fill: 'rgba(255,255,255,0.4)', fontSize: getLineChartFontSize() + 1, fontWeight: 600 }}
                    />
                    <YAxis
                      stroke="rgba(255,255,255,0.3)"
                      fontSize={getLineChartFontSize()}
                      axisLine={false}
                      label={{ value: 'Student Count', angle: -90, position: 'insideLeft', offset: -5, fill: 'rgba(255,255,255,0.4)', fontSize: getLineChartFontSize() + 1, fontWeight: 600 }}
                    />
                    <Tooltip cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1 }} contentStyle={{ background: '#1a1b1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px' }} labelStyle={{ color: '#ffffff', fontWeight: 600 }} itemStyle={{ color: '#cbd5e1' }} />
                    <Line 
                      type="monotone" 
                      dataKey="count" 
                      stroke="#3b82f6" 
                      strokeWidth={4}
                      dot={{ fill: '#3b82f6', strokeWidth: 2, r: 6 }}
                      activeDot={{ r: 8, strokeWidth: 0 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Students - Large & Side-by-Side */}
            <div className="leaderboards-row-expanded">
              <div className="leader-panel premium-glass">
                <div className="panel-head">
                  <ArrowUpRight className="text-green" size={24} />
                  <div>
                    <h3>Excellence Leaderboard</h3>
                    <p className="u-text-10px u-opacity-50">{subjectLeaderboard.mock_name}</p>
                  </div>
                </div>
                <div className="leader-grid">
                  {subjectLeaderboard.top.map((student, i) => (
                    <div key={i} className="leader-row-item">
                      <span className="rank">#{i + 1}</span>
                      <div className="s-avatar">{student.name.charAt(0)}</div>
                      <span className="s-name">{student.name}</span>
                      <span className="s-score text-green">{student.score}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="leader-panel premium-glass">
                <div className="panel-head">
                  <ArrowDownRight className="text-red" size={24} />
                  <div>
                    <h3>Improvement Required</h3>
                    <p className="u-text-10px u-opacity-50">{subjectLeaderboard.mock_name}</p>
                  </div>
                </div>
                <div className="leader-grid">
                  {subjectLeaderboard.bottom.map((student, i) => (
                    <div key={i} className="leader-row-item">
                      <span className="rank">#{i + 1}</span>
                      <div className="s-avatar dark">{student.name.charAt(0)}</div>
                      <span className="s-name">{student.name}</span>
                      <span className="s-score text-red">{student.score}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
