import React, { useState, useEffect } from 'react';
import {
  Users,
  TrendingUp,
  UserMinus,
  CheckCircle2,
  Search,
  Filter,
  ArrowLeft,
  Calendar,
  School,
  PieChart as PieChartIcon,
  Download,
  ChevronDown
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie
} from 'recharts';

import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { getEnrollments, getEnrollmentSummary } from '../../api/admin/people';
import { getForms } from '../../api/admin/academics';
import { PATHS } from '../../routes/paths';
import { useTitle } from '../../hooks/useTitle';
import Pagination from '../../components/Common/Pagination';
import GenesisLoader from '../../components/Common/GenesisLoader';

import './AdminCommon.css';
import './AdminEnrollments.css';

const AdminEnrollments = () => {
  useTitle('Enrollment Intelligence');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [enrollments, setEnrollments] = useState([]);
  const [forms, setForms] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedForm, setSelectedForm] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedEnrollmentIds, setExpandedEnrollmentIds] = useState(() => new Set());
  const itemsPerPage = 20;

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    setExpandedEnrollmentIds(new Set());
  }, [searchQuery, selectedForm, selectedStatus]);

  const toggleEnrollmentCard = (enrollmentId) => {
    setExpandedEnrollmentIds(prev => {
      const next = new Set(prev);
      if (next.has(enrollmentId)) {
        next.delete(enrollmentId);
      } else {
        next.add(enrollmentId);
      }
      return next;
    });
  };

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [summaryRes, enrollRes, formRes] = await Promise.all([
        getEnrollmentSummary(),
        getEnrollments(),
        getForms(),
        new Promise(resolve => setTimeout(resolve, 1500)) // Simulation delay
      ]);

      setSummary(summaryRes);
      setEnrollments(enrollRes?.results || (Array.isArray(enrollRes) ? enrollRes : []));
      setForms(formRes?.results || (Array.isArray(formRes) ? formRes : []));
    } catch (err) {
      console.error('Failed to fetch enrollment data:', err);
    } finally {
      setLoading(false);
    }
  };

  const currentAcademicYearLabel = (window.__ACADEMICS_ACTIVE_YEAR__ && window.__ACADEMICS_ACTIVE_YEAR__.year)
    ? String(window.__ACADEMICS_ACTIVE_YEAR__.year)
    : null;

  const currentYearEnrollments = enrollments.filter((e) => {
    if (!currentAcademicYearLabel) return true;
    return String(e.academic_year_label || '') === currentAcademicYearLabel;
  });

  const filteredEnrollments = currentYearEnrollments.filter(e => {
    const matchesSearch =
      e.student_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.admission_number?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesForm = selectedForm === 'all' || String(e.form) === String(selectedForm);
    const matchesStatus = selectedStatus === 'all' || e.status === selectedStatus;

    return matchesSearch && matchesForm && matchesStatus;
  });

  const handleExportReport = () => {
    if (filteredEnrollments.length === 0) return;

    const headers = ['Student Name', 'Gender', 'Admission ID', 'Form / Class', 'Academic Year', 'Enrollment Status', 'Joined Date'];
    const rows = filteredEnrollments.map(e => [
      e.student_name || '',
      e.gender || '',
      e.admission_number || '',
      e.form_name || '',
      e.academic_year_label || '',
      e.status_display || e.status || '',
      e.created_at ? new Date(e.created_at).toLocaleDateString() : ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(val => `"${val.replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Enrollment_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Prepare Chart Data
  const trendData = summary?.trend_data || [];
  const formDistribution = Object.entries(summary?.form_distribution || {}).map(([name, value]) => ({ name, value }));
  const genderDistribution = Object.entries(summary?.gender_distribution || {}).map(([name, value]) => ({ name, value }));

  const COLORS = ['#D4A017', '#10B981', '#8B5CF6', '#3B82F6', '#F59E0B'];

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  if (loading && !summary) {
    return <GenesisLoader fullScreen loading={true} message="Accessing Enrollment Vault..." />;
  }

  return (
    <div className="admin-container enrollment-hub">
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="admin-header"
      >
        <div className="u-flex u-items-center u-gap-4">
          <button onClick={() => navigate(PATHS.ADMIN.DASHBOARD)} className="back-link-btn">
            <ArrowLeft className="u-w-5 u-h-5" />
          </button>
          <div>
            <h1 className="admin-title u-text-white">Enrollment <span className="u-text-gradient-imperial">Intelligence</span></h1>
            <p className="admin-subtitle">Monitoring institutional population and academic lifecycle.</p>
          </div>
        </div>

        <div className="admin-btn-group">
          <PremiumButton variant="glass" size="md" onClick={handleExportReport} disabled={filteredEnrollments.length === 0}>
            <Download className="u-w-4 u-h-4 u-mr-2" /> Export Report
          </PremiumButton>
          <PremiumButton variant="primary" size="md" onClick={() => navigate(PATHS.ADMIN.PEOPLE_BASE + '?batch=true')}>
            <Users className="u-w-4 u-h-4 u-mr-2" /> Batch Onboarding
          </PremiumButton>
        </div>
      </motion.div>

      <motion.div
        variants={containerVariants}
        initial="u-hidden"
        animate="show"
        className="admin-section"
      >
        {/* KPI Row */}
        <div className="admin-grid-4">
          <motion.div variants={itemVariants}>
            <GlassCard illuminated className="kpi-card-detailed" style={{ '--orb-color': 'var(--genesis-gold-imperial)' }}>
              <div className="kpi-content">
                <p className="kpi-label"><Users className="u-w-4 u-h-4 u-mr-2" /> TOTAL ENROLLED</p>
                <h2 className="kpi-value">{summary?.totals?.total || 0}</h2>
                <div className="stat-badge success">All Time Records</div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <GlassCard className="kpi-card-detailed" style={{ '--orb-color': 'var(--accent-emerald)' }}>
              <div className="kpi-content">
                <p className="kpi-label"><CheckCircle2 className="u-w-4 u-h-4 u-mr-2" /> ACTIVE ENROLLMENT</p>
                <h2 className="kpi-value">{summary?.totals?.active || 0}</h2>
                <div className="stat-badge info">Current Academic Year</div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <GlassCard className="kpi-card-detailed" style={{ '--orb-color': 'var(--accent-gold)' }}>
              <div className="kpi-content">
                <p className="kpi-label"><TrendingUp className="u-w-4 u-h-4 u-mr-2" /> MONTHLY GROWTH</p>
                <h2 className="kpi-value">+{trendData[trendData.length - 1]?.count || 0}</h2>
                <div className="stat-badge warning">New Students Added</div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div variants={itemVariants}>
            <GlassCard className="kpi-card-detailed" style={{ '--orb-color': 'var(--accent-purple)' }}>
              <div className="kpi-content">
                <p className="kpi-label"><UserMinus className="u-w-4 u-h-4 u-mr-2" /> WITHDRAWN / COMPLETED</p>
                <h2 className="kpi-value">{(summary?.totals?.withdrawn || 0) + (summary?.totals?.completed || 0)}</h2>
                <div className="stat-badge danger">Transferred / Graduated</div>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        {/* Analytics Row */}
        <div className="admin-grid-sidebar">
          {/* Trend Chart */}
          <motion.div variants={itemVariants}>
            <GlassCard className="chart-card-hub" hover={false}>
              <div className="u-flex-between u-mb-6">
                <div>
                  <h3 className="section-title">Institutional Growth Trend</h3>
                  <p className="section-subtitle">Enrollment spikes over the last 12 months</p>
                </div>
                <TrendingUp className="u-w-6 u-h-6 u-text-genesis-gold-imperial u-opacity-50" />
              </div>
              <div className="u-h-250px u-w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <defs>
                      <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--genesis-gold-imperial)" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="var(--genesis-gold-imperial)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="rgba(255,255,255,0.3)"
                      fontSize={10}
                      tickFormatter={(val) => new Date(val).toLocaleDateString('en-US', { month: 'short' })}
                    />
                    <YAxis stroke="rgba(255,255,255,0.3)" fontSize={10} />
                    <Tooltip
                      contentStyle={{ background: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', color: 'white' }}
                      itemStyle={{ color: 'var(--genesis-gold-imperial)' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      stroke="var(--genesis-gold-imperial)"
                      fillOpacity={1}
                      fill="url(#colorCount)"
                      strokeWidth={3}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </motion.div>

          {/* Side distribution */}
          <motion.div variants={itemVariants}>
            <GlassCard className="chart-card-hub" hover={false}>
              <h3 className="section-title u-mb-4">Class Distribution</h3>
              <div className="u-h-250px">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={formDistribution} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" stroke="white" fontSize={10} width={80} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {formDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        {/* Detailed Listing */}
        <motion.div variants={itemVariants}>
          <GlassCard className="listing-card-hub" hover={false}>
            <div className="hub-controls u-border-b u-border-white-5 u-pb-4 u-mb-4 u-flex-between u-flex-wrap u-gap-4">
              <div className="search-box-detailed u-flex-1 u-max-w-md">
                <Search className="search-icon-dim" />
                <input
                  type="text"
                  placeholder="Search students by name or admission number..."
                  className="hub-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="filter-pill-group u-flex u-gap-3">
                <div className="filter-pill">
                  <School className="u-w-3 u-h-3 u-mr-2" />
                  <select value={selectedForm} onChange={(e) => setSelectedForm(e.target.value)}>
                    <option value="all">All Forms</option>
                    {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
                <div className="filter-pill">
                  <Filter className="u-w-3 u-h-3 u-mr-2" />
                  <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
                    <option value="all">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="WITHDRAWN">Withdrawn</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="table-responsive-hub">
              <table className="hub-data-table">
                <thead>
                  <tr>
                    <th>Student Identity</th>
                    <th>Admission ID</th>
                    <th>Form / Class</th>
                    <th>Academic Year</th>
                    <th>Enrollment Status</th>
                    <th>Joined Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEnrollments.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="u-py-12 u-text-center u-text-text-muted">
                        <p>No enrollment records found matching your criteria.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredEnrollments
                      .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                      .map(e => {
                        const isExpanded = expandedEnrollmentIds.has(e.id);

                        return (
                          <tr
                            key={e.id}
                            className={`hub-row ${isExpanded ? 'hub-card-expanded' : 'hub-card-collapsed'}`}
                          >
                            <td className="identity-cell">
                              <div className="enrollment-card-summary">
                                <div className="identity-main">
                                  <div className="identity-avatar">{e.student_name?.[0]}</div>
                                  <div>
                                    <p className="primary-text">{e.student_name}</p>
                                    <p className="secondary-text u-uppercase u-text-10px u-tracking-widest">{e.gender}</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="enrollment-card-toggle"
                                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} enrollment details for ${e.student_name}`}
                                  aria-expanded={isExpanded}
                                  onClick={() => toggleEnrollmentCard(e.id)}
                                >
                                  <ChevronDown size={18} />
                                </button>
                              </div>
                            </td>
                            <td className="id-cell">{e.admission_number}</td>
                            <td className="form-cell">
                              <span className="form-tag">{e.form_name}</span>
                            </td>
                            <td className="year-cell u-text-text-secondary">{e.academic_year_label}</td>
                            <td>
                              <span className={`status-pill ${e.status?.toLowerCase()}`}>
                                {e.status_display}
                              </span>
                            </td>
                            <td className="date-cell u-text-text-secondary">
                              {new Date(e.created_at).toLocaleDateString()}
                            </td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={filteredEnrollments.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
            />
          </GlassCard>
        </motion.div>
      </motion.div>
    </div>
  );
};

export default AdminEnrollments;
