import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  BookOpen,
  Award,
  Compass,
  ShieldCheck,
  Target,
  Info,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Bot
} from 'lucide-react';
import { studentGetAnalytics } from '../../api/student/student';
import AccessRestrictedCard from '../../components/Common/AccessRestrictedCard';
import AIRotatingPulseLoader from '../../components/Common/AIRotatingPulseLoader';
import { PATHS } from '../../routes/paths';
import './StudentAnalytics.css';

export default function StudentAnalytics() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [withheldData, setWithheldData] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      setWithheldData(null);
      const response = await studentGetAnalytics(false);
      setData(response);
    } catch (err) {
      if (err.status === 403 && err.data?.withheld) {
        setWithheldData(err.data);
      } else {
        setError(err.message || 'Failed to load diagnostic analytics.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const loadPersonalGuidance = async () => {
    // Safeguard: Check whether assessment data has changed before calling AI
    if (data?.ai_coach && data?.has_changed === false) {
      return;
    }
    try {
      setAiLoading(true);
      setAiError(null);
      const response = await studentGetAnalytics(true);
      setData((current) => ({
        ...current,
        ai_coach: response.ai_coach,
        ai_cached: response.ai_cached,
        has_changed: response.has_changed,
        cache_message: response.cache_message,
      }));
    } catch (err) {
      setAiError(err.message || 'Unable to load personal guidance.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="analytics-loading-container">
        <div className="analytics-spinner"></div>
        <p>Analyzing assessment records and computing stanine diagnostics...</p>
      </div>
    );
  }

  if (withheldData) {
    return (
      <div style={{ padding: '2rem 1rem' }}>
        <AccessRestrictedCard
          title="Analytics Access Restricted"
          message={withheldData.message || "Your diagnostic analytics are withheld due to outstanding school fee arrears. Please clear your balance to unlock academic insights."}
          balance={withheldData.balance}
          financePath={PATHS.STUDENT.FINANCE}
          onBack={() => navigate(-1)}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="student-analytics-container">
        <div className="analytics-empty-card">
          <div className="analytics-empty-icon">
            <AlertTriangle size={26} />
          </div>
          <h3>Unable to Load Diagnostics</h3>
          <p>{error}</p>
          <button onClick={fetchAnalytics} className="btn-analytics-retry">
            <RefreshCw size={16} />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  // Handle empty assessment baseline
  const hasAssessments = data && (data.total_assessments > 0 || (data.subjects && data.subjects.length > 0));

  if (!hasAssessments) {
    return (
      <div className="student-analytics-container">
        {/* Hero Section */}
        <div className="analytics-hero">
          <div className="analytics-hero-badge">Performance Insights</div>
          <h1>Examination Analytics</h1>
          <p className="analytics-hero-subtext">
            Personalized Best-6 Stanine analysis, syllabus mastery tracking, and targeted revision guidance.
          </p>
        </div>

        <div className="analytics-empty-card">
          <div className="analytics-empty-icon">
            <BookOpen size={26} />
          </div>
          <h3>No Assessment Records Yet</h3>
          <p>
            Diagnostic analysis requires examination records. Once your mock exam scores or terminal grades are entered by your subject teachers, this dashboard will automatically generate your stanine breakdown, core qualifying status, and revision prescriptions.
          </p>
        </div>
      </div>
    );
  }

  const {
    aggregate_best6,
    readiness_tier,
    overall_average,
    total_assessments,
    assessment_type,
    core_gatekeeper = {},
    velocity_indicators = {},
    interventions = [],
    performance = {},
    ai_coach,
    ai_cached,
    has_changed,
    cache_message
  } = data;

  // Gatekeeper status pill class helper
  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Distinction':
        return 'distinction';
      case 'Credit':
        return 'credit';
      case 'Pass':
        return 'pass';
      default:
        return 'needs-attention';
    }
  };

  // Velocity status badge helper
  const renderVelocityBadge = (status, delta) => {
    if (status === 'Surging') {
      return (
        <span className="velocity-badge surging">
          <TrendingUp size={14} />
          <span>Surging (+{delta})</span>
        </span>
      );
    }
    if (status === 'Backsliding') {
      return (
        <span className="velocity-badge backsliding">
          <TrendingDown size={14} />
          <span>Backsliding ({delta})</span>
        </span>
      );
    }
    if (status === 'Steady') {
      return (
        <span className="velocity-badge steady">
          <Minus size={14} />
          <span>Steady ({delta >= 0 ? `+${delta}` : delta})</span>
        </span>
      );
    }
    return (
      <span className="velocity-badge baseline">
        <span>Baseline</span>
      </span>
    );
  };

  // Construct dynamic AI executive diagnosis based on student assessment metrics
  const getExecutiveDiagnosis = () => {
    if (ai_coach && typeof ai_coach === 'object' && ai_coach.summary) {
      return ai_coach.summary;
    }

    let topSubject = null;
    let topDelta = -Infinity;
    Object.entries(velocity_indicators).forEach(([sub, vel]) => {
      if (vel && typeof vel.delta === 'number' && vel.delta > topDelta) {
        topDelta = vel.delta;
        topSubject = sub;
      }
    });

    let vulnerableCore = null;
    let maxStanine = -1;
    Object.entries(core_gatekeeper).forEach(([sub, info]) => {
      if (info && typeof info.stanine === 'number' && info.stanine > maxStanine) {
        maxStanine = info.stanine;
        vulnerableCore = sub;
      }
    });

    const aggFormatted = aggregate_best6 !== null && aggregate_best6 !== undefined
      ? `Aggregate ${String(aggregate_best6).padStart(2, '0')}`
      : 'current standing';

    if (vulnerableCore && maxStanine >= 5) {
      const topNote = topSubject && topDelta > 0 ? `${topSubject} is improving nicely (+${topDelta}%)` : 'several subjects are making steady progress';
      return `Your practice tests currently place you at ${aggFormatted} (${readiness_tier || 'Qualifying Range'}). While ${topNote}, ${vulnerableCore} needs some extra practice. Giving more of your study time to ${vulnerableCore} will give you the biggest boost toward your dream senior high school.`;
    }

    if (vulnerableCore) {
      return `You are in a promising position with ${aggFormatted} (${readiness_tier || 'Competitive Standing'})! All 4 core subjects are on track. Spending 15 minutes each day reviewing ${vulnerableCore} will help keep your grades high.`;
    }

    return `Your overall average is ${overall_average || 0}% across your recorded exams. Practicing past questions each week will help you stay sharp.`;
  };

  return (
    <div className="student-analytics-container">
      {/* Hero Section */}
      <div className="analytics-hero">
        <div className="analytics-hero-badge">
          <Sparkles size={13} className="sparkle-pulse" />
          <span>Genesis AI Diagnostic Engine</span>
        </div>
        <h1>Diagnostic &amp; Examination Analytics</h1>
        <p className="analytics-hero-subtext">
          Personalized Best-6 Stanine simulation, core qualifying benchmarks, and AI-synthesized revision prescriptions.
        </p>
      </div>

      {/* Mandatory Anti-Complacency Diagnostic Disclaimer */}
      <div className="analytics-disclaimer-banner" role="alert">
        <div className="disclaimer-icon-wrap">
          <Info size={22} />
        </div>
        <div className="disclaimer-content">
          <div className="disclaimer-title">Notice: Indicative Preparatory Diagnostics</div>
          <p className="disclaimer-body">
            This analysis is an indicative practice simulation designed to identify academic strengths and remedial targets. It is not an official final certificate or placement award and <strong>does not constitute a guarantee of senior high school placement or grade attainment</strong>. Continuous revision, consistent practice, and exam discipline remain essential.
          </p>
        </div>
      </div>

    
      {/* Key Metric Summary Cards */}
      <div className="analytics-metrics-grid">
        {/* Stanine Aggregate Card */}
        <div className="analytics-metric-card">
          <div className="metric-card-header">
            <span className="metric-card-title">Best-6 Stanine Aggregate</span>
            <div className="metric-card-icon teal">
              <Award size={18} />
            </div>
          </div>
          <div className="metric-card-value">
            {aggregate_best6 !== null && aggregate_best6 !== undefined
              ? String(aggregate_best6).padStart(2, '0')
              : 'N/A'}
          </div>
          <div className="metric-card-subtext">
            Computed from 4 Core Subjects + Top 2 Electives (Lowest aggregate is best).
          </div>
        </div>

        {/* Diagnostic Readiness Tier Card */}
        <div className="analytics-metric-card">
          <div className="metric-card-header">
            <span className="metric-card-title">Diagnostic Benchmark</span>
            <div className="metric-card-icon amber">
              <Compass size={18} />
            </div>
          </div>
          <div className="metric-card-value" style={{ fontSize: '1.2rem', minHeight: '2.1rem', display: 'flex', alignItems: 'center' }}>
            {readiness_tier || 'Pending Data'}
          </div>
          <div className="metric-card-subtext">
            Simulated performance bracket based on preparatory assessment scores.
          </div>
        </div>

        {/* Assessment Baseline Card */}
        <div className="analytics-metric-card">
          <div className="metric-card-header">
            <span className="metric-card-title">Assessment Baseline</span>
            <div className="metric-card-icon indigo">
              <BookOpen size={18} />
            </div>
          </div>
          <div className="metric-card-value">
            {total_assessments} {total_assessments === 1 ? 'Exam' : 'Exams'}
          </div>
          <div className="metric-card-subtext">
            Source: {assessment_type || 'Internal Assessments'}
          </div>
        </div>

        {/* Overall Average Card */}
        <div className="analytics-metric-card">
          <div className="metric-card-header">
            <span className="metric-card-title">Cumulative Average</span>
            <div className="metric-card-icon">
              <Target size={18} />
            </div>
          </div>
          <div className="metric-card-value">
            {overall_average !== null && overall_average !== undefined
              ? `${overall_average}%`
              : 'N/A'}
          </div>
          <div className="metric-card-subtext">
            Average across all recorded examinable subjects.
          </div>
        </div>
      </div>

      {/* Core Gatekeeper Qualifying Subjects */}
      <section className="analytics-section">
        <div className="analytics-section-header">
          <h2 className="analytics-section-title">
            <ShieldCheck size={20} color="#0d9488" />
            <span>Core Gatekeeper Qualifying Benchmarks</span>
          </h2>
          <span className="analytics-section-badge">Mandatory 4 Cores</span>
        </div>
        <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '-0.5rem', marginBottom: '1.25rem' }}>
          Placement into competitive senior high school programmes requires passing all four core foundation subjects.
        </p>

        {Object.keys(core_gatekeeper).length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: '#94a3b8' }}>No core subject scores recorded yet.</p>
        ) : (
          <div className="core-gatekeeper-grid">
            {Object.entries(core_gatekeeper).map(([subName, info]) => (
              <div key={subName} className="gatekeeper-card">
                <div className="gatekeeper-card-header">
                  <span className="gatekeeper-subject-name" title={subName}>{subName}</span>
                  <span className={`gatekeeper-status-pill ${getStatusPillClass(info.status)}`}>
                    {info.status}
                  </span>
                </div>
                <div className="gatekeeper-stats-row">
                  <span className="gatekeeper-score">{info.score}%</span>
                  <span className="gatekeeper-grade">Grade: {info.grade || '—'}</span>
                  <span className="gatekeeper-stanine">Stanine: {info.stanine}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Subject Trajectory & Velocity */}
      <section className="analytics-section">
        <div className="analytics-section-header">
          <h2 className="analytics-section-title">
            <TrendingUp size={20} color="#0284c7" />
            <span>Subject Performance Trajectory &amp; Velocity</span>
          </h2>
          <span className="analytics-section-badge">Trend Analysis</span>
        </div>

        <div className="velocity-table-wrapper">
          <table className="velocity-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Latest Score</th>
                <th>Performance Level</th>
                <th>Velocity / Trend</th>
                <th>AI Diagnostic Flag</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(performance).length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#94a3b8' }}>
                    No subject examination records found.
                  </td>
                </tr>
              ) : (
                Object.entries(performance).map(([subName, records]) => {
                  const latestRecord = records[records.length - 1] || {};
                  const latestScore = latestRecord.score ?? '—';
                  const vel = velocity_indicators[subName] || { status: 'Baseline', delta: 0 };
                  const scoreNum = typeof latestScore === 'number' ? latestScore : 0;

                  return (
                    <tr key={subName}>
                      <td style={{ fontWeight: 600 }}>{subName}</td>
                      <td>
                        <span style={{ fontWeight: 700 }}>{latestScore}%</span>
                        {latestRecord.grade && (
                          <span style={{ fontSize: '0.78rem', color: '#64748b', marginLeft: '0.4rem' }}>
                            ({latestRecord.grade})
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="score-progress-bar-container">
                          <div className="score-bar-track">
                            <div
                              className="score-bar-fill"
                              style={{
                                width: `${Math.min(Math.max(scoreNum, 0), 100)}%`,
                                background: scoreNum >= 75 ? '#0d9488' : (scoreNum >= 50 ? '#0284c7' : '#e11d48')
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', minWidth: '32px' }}>
                            {scoreNum}%
                          </span>
                        </div>
                      </td>
                      <td>
                        {renderVelocityBadge(vel.status, vel.delta)}
                      </td>
                      <td>
                        {vel.status === 'Surging' ? (
                          <span className="ai-table-flag surging">
                            <Sparkles size={12} /> Grade Accelerator
                          </span>
                        ) : vel.status === 'Backsliding' ? (
                          <span className="ai-table-flag warning">
                            <AlertTriangle size={12} /> Stanine Drag Risk
                          </span>
                        ) : (
                          <span className="ai-table-flag steady">
                            <CheckCircle2 size={12} /> Stable Trajectory
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
  {/* Genesis AI Diagnostic Trigger Banner (Shown before student requests AI) */}
      {!ai_coach && !aiLoading && (
        <div className="ai-cta-card">
          <div className="ai-cta-header">
            <div className="ai-cta-badge">
              <Sparkles size={14} className="sparkle-pulse" />
              <span>Genesis AI Diagnostic Engine</span>
            </div>
            <div className="ai-model-tag">
              <Bot size={13} />
              <span>Model: Gemini 3.7 Flash</span>
            </div>
          </div>
          <div className="ai-cta-body">
            <h3>Generate AI Preparatory Diagnostic &amp; Revision Strategy</h3>
            <p>
              Activate Genesis AI to evaluate your WAEC Best-6 stanines, analyze core gatekeeper vulnerabilities, and synthesize a personalized revision roadmap.
            </p>
            <button
              type="button"
              className="btn-ai-cta-trigger"
              onClick={loadPersonalGuidance}
              disabled={aiLoading}
            >
              <Sparkles size={15} />
              <span>Generate AI Diagnostic &amp; Study Plan</span>
            </button>
          </div>
        </div>
      )}

      {/* Rotating 3-step pulse loading state showing model analyzing data */}
      {aiLoading && (
        <AIRotatingPulseLoader
          title="Genesis AI Diagnostic Engine"
          subtitle="Analyzing assessment baseline and formulating revision strategy"
          modelName="Gemini 3.7 Flash"
          steps={[
            "Scanning assessment records & WAEC Best-6 stanines...",
            "Evaluating core gatekeeper mastery & trajectory velocity...",
            "Synthesizing personalized revision strategy via Gemini 3.7 Flash..."
          ]}
        />
      )}

      {/* AI Executive Diagnostic Card (Shown ONLY after student requests AI or when saved) */}
      {ai_coach && (
        <div className="ai-executive-card">
          <div className="ai-executive-header">
            <div className="ai-executive-badge">
              <Sparkles size={14} className="sparkle-pulse" />
              <span>Genesis AI Academic Diagnostic</span>
            </div>
            <div className="ai-realtime-group">
              {has_changed === false ? (
                <span className="ai-saved-pill" title="No grade changes detected. Showing saved analysis.">
                  <CheckCircle2 size={12} /> Saved Analysis Up-to-Date
                </span>
              ) : (
                <span className="ai-changed-pill" title="New marks detected. Re-analysis recommended.">
                  <AlertTriangle size={12} /> Grade Records Updated
                </span>
              )}
              <span className="ai-model-pill-sm">Gemini 3.7 Flash</span>
            </div>
          </div>
          <p className="ai-executive-body">
            "{getExecutiveDiagnosis()}"
          </p>
          <div className="ai-executive-footer">
            <Bot size={14} className="ai-bot-icon" />
            <span>
              {has_changed === false
                ? `Saved analysis for ${total_assessments} assessment records (WAEC Best-6 predictive stanines).`
                : `Synthesized by Google Gemini 3.7 Flash from ${total_assessments} assessment records.`}
            </span>
          </div>
        </div>
      )}

      {/* Actionable Revision Prescriptions */}
      {interventions && interventions.length > 0 && (
        <section className="analytics-section ai-interventions-section">
          <div className="analytics-section-header">
            <h2 className="analytics-section-title">
              <Sparkles size={20} color="#6366f1" />
              <span>Recommended Study Targets &amp; Plan</span>
            </h2>
            <span className="analytics-section-badge ai-badge-accent">
              <Sparkles size={11} /> Step-by-Step Plan
            </span>
          </div>

          <div className="interventions-list">
            {interventions.map((action, idx) => {
              const isObj = typeof action === 'object' && action !== null;
              const title = isObj ? action.title : null;
              const desc = isObj ? (action.description || action.title || '') : String(action);
              const severity = isObj ? action.severity : 'info';
              const itemClass = severity === 'high' ? 'critical' : (severity === 'medium' ? 'warning' : 'info');

              return (
                <div key={idx} className={`intervention-item ${itemClass}`}>
                  <span className="intervention-bullet">
                    {severity === 'high' ? '⚠️' : (severity === 'medium' ? '📌' : '🎯')}
                  </span>
                  <div className="intervention-content" style={{ flex: 1 }}>
                    {title && (
                      <strong className="intervention-title" style={{ display: 'block', marginBottom: '0.25rem', color: 'inherit' }}>
                        {title}
                      </strong>
                    )}
                    <p style={{ margin: 0, color: 'inherit', lineHeight: 1.5 }}>{desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}


    </div>
  );
}

