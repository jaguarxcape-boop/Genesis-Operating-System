import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Map, GraduationCap, Building2, Layers, Plus, Calendar, Hash, User, Info, 
  Settings, Search, Filter, TrendingUp, Zap, Briefcase, Users, UserCheck, ShieldCheck
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import { 
  getYears, getTerms, getDepartments, getForms, getSubjects, 
  createYear, createTerm, createDepartment, createForm, createSubject,
  updateYear, updateTerm, updateDepartment, updateForm, updateSubject
} from '../../api/admin/academics';
import { getEnrollments, getSubjectAssignments } from '../../api/admin/people';
import useTenantStore from '../../store/tenantStore';
import useAcademicStore from '../../store/academicStore';
import InstitutionalFocusBar from '../../components/Admin/InstitutionalFocusBar';
import AuditBlockerModal from '../../components/Admin/AuditBlockerModal';
import './AcademicsManager.css';

import { useAuthStore } from '../../store/authStore';

export default function AcademicsManager() {
  const { isAuthenticated } = useAuthStore();
  const { schoolId } = useTenantStore();
  const [activeTab, setActiveTab] = useState('years');
  const [data, setData] = useState({ 
    years: [], terms: [], depts: [], forms: [], subjects: [],
    enrollments: [], assignments: [] 
  });
  const { focusYearId, focusTermId, hydrateFocus } = useAcademicStore();
  const [modalOpen, setModalOpen] = useState(null); // 'year', 'term', 'dept', 'form', 'subject'
  const [editingItem, setEditingItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditBlockers, setAuditBlockers] = useState(null);
  const [auditType, setAuditType] = useState('Year');
  const [selectedYearId, setSelectedYearId] = useState(null);
  const [selectedTermId, setSelectedTermId] = useState(null);
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [selectedFormId, setSelectedFormId] = useState(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [y, t, d, f, s, e, a] = await Promise.all([
        getYears(), getTerms(), getDepartments(), getForms(), getSubjects(),
        getEnrollments(), getSubjectAssignments()
      ]);
      setData({ 
        years: y?.results || (Array.isArray(y) ? y : []), 
        terms: t?.results || (Array.isArray(t) ? t : []), 
        depts: d?.results || (Array.isArray(d) ? d : []), 
        forms: f?.results || (Array.isArray(f) ? f : []),
        subjects: s?.results || (Array.isArray(s) ? s : []),
        enrollments: e?.results || (Array.isArray(e) ? e : []),
        assignments: a?.results || (Array.isArray(a) ? a : [])
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (schoolId || isAuthenticated) {
      hydrateFocus();
      fetchAll();
    }
  }, [schoolId, isAuthenticated, focusYearId, focusTermId]);

  const handleSubmit = async (e, type) => {
    if (submitting) return;
    e.preventDefault();
    
    setSubmitting(true);
    setError(null);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    
    // Handle checkbox
    payload.is_active = !!formData.get('is_active');

    try {
      if (editingItem) {
        // UPDATE MODE (PATCH)
        if (type === 'year') await updateYear(editingItem.id, payload);
        if (type === 'term') await updateTerm(editingItem.id, payload);
        if (type === 'dept') await updateDepartment(editingItem.id, payload);
        if (type === 'form') await updateForm(editingItem.id, payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.forms.selectedOptions).map(opt => opt.value);
          await updateSubject(editingItem.id, payload);
        }
      } else {
        // CREATE MODE (POST)
        if (type === 'year') await createYear(payload);
        if (type === 'term') await createTerm(payload);
        if (type === 'dept') await createDepartment(payload);
        if (type === 'form') await createForm(payload);
        if (type === 'subject') {
          payload.forms = Array.from(e.target.forms.selectedOptions).map(opt => opt.value);
          await createSubject(payload);
        }
      }
      
      setModalOpen(null);
      setEditingItem(null);
      fetchAll();
    } catch (err) {
      setError(err.message || `Failed to ${editingItem ? 'update' : 'create'} ${type}`);
      console.error(`Error in ${type} operation:`, err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (item, type) => {
    setEditingItem(item);
    setModalOpen(type);
  };

  const openAddModal = (type) => {
    setEditingItem(null);
    setModalOpen(type);
  }

  const handleToggleActive = async (id, type, currentStatus) => {
    setError(null);
    try {
      const payload = { is_active: !currentStatus };
      if (type === 'year') await updateYear(id, payload);
      if (type === 'term') await updateTerm(id, payload);
      fetchAll();
    } catch (err) {
      if (err.data && err.data.blockers) {
        setAuditBlockers(err.data.blockers);
        setAuditType(type === 'year' ? 'Academic Year' : 'Academic Term');
        setShowAuditModal(true);
      } else {
        setError(err.message || `Failed to update ${type} status`);
        alert(err.message); // Fallback for network errors
      }
    }
  };

  return (
    <div className="admin-container admin-section academics-manager-container">

      <div className="admin-header">
        <div>
          <h1 className="admin-title">Academic Governance</h1>
          <p className="admin-subtitle">Calibrate the institutional framework and academic infrastructure</p>
        </div>
      </div>

      <InstitutionalFocusBar />

      <GlassCard hover={false} className="admin-glass-reduced" style={{ minHeight: '600px', padding: '1.5rem' }}>
        <div className="academics-tab-bar">
          <button 
            className={`academics-nav-btn ${activeTab === 'years' ? 'active' : ''}`}
            onClick={() => { setActiveTab('years'); setSelectedYearId(null); setSelectedTermId(null); }}
          >
            <span className="step-tag">01 INFRA</span>
            <span className="nav-btn-icon-group">
                <Map className="icon-md"/>
                <span>Sessions</span>
            </span>
          </button>

          <div className="sidebar-divider" />

          <button 
            className={`academics-nav-btn ${activeTab === 'depts' ? 'active' : ''}`}
            onClick={() => { setActiveTab('depts'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
          >
            <span className="step-tag">03 ORG</span>
            <span className="nav-btn-icon-group">
                <Building2 className="icon-md"/>
                <span>Depts</span>
            </span>
          </button>

          <button 
            className={`academics-nav-btn ${activeTab === 'forms' ? 'active' : ''}`}
            onClick={() => { setActiveTab('forms'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
          >
            <span className="step-tag">04 SCOPE</span>
            <span className="nav-btn-icon-group">
                <Layers className="icon-md"/>
                <span>Forms</span>
            </span>
          </button>
          
          <button 
            className={`academics-nav-btn ${activeTab === 'subjects' ? 'active' : ''}`}
            onClick={() => { setActiveTab('subjects'); setSelectedDeptId(null); setSelectedFormId(null); setSelectedSubjectId(null); }}
          >
            <span className="step-tag">05 CONTENT</span>
            <span className="nav-btn-icon-group">
                <GraduationCap className="icon-md"/>
                <span>Subjects</span>
            </span>
          </button>

          <div className="academics-tab-actions">
            {activeTab === 'years' && !selectedYearId && !selectedTermId && <PremiumButton onClick={() => openAddModal('year')} size="sm" variant="primary"><Plus className="icon-sm icon-margin"/> Add Year</PremiumButton>}
            {activeTab === 'depts' && !selectedDeptId && <PremiumButton onClick={() => openAddModal('dept')} size="sm" variant="primary"><Plus className="icon-sm icon-margin"/> New Dept</PremiumButton>}
            {activeTab === 'subjects' && !selectedSubjectId && <PremiumButton onClick={() => openAddModal('subject')} size="sm" variant="primary"><Plus className="icon-sm icon-margin"/> New Subject</PremiumButton>}
            {activeTab === 'forms' && !selectedFormId && <PremiumButton onClick={() => openAddModal('form')} size="sm" variant="primary"><Plus className="icon-sm icon-margin"/> Register Form</PremiumButton>}
          </div>
        </div>

            {loading ? (
              <div className="admin-skeleton admin-full-skeleton u-flex-center u-text-text-muted">
                Synchronizing Governance Data...
              </div>
            ) : (
              <div className="tab-content-transition academics-card-grid">
                {activeTab === 'years' && !selectedYearId && (
                  data.years.length > 0 ? (
                    data.years.map(y => (
                      <div key={y.id} className="academics-entity-card clickable-card" onClick={() => setSelectedYearId(y.id)} style={{ cursor: 'pointer' }}>
                        <div className="entity-card-header">
                           <div className="entity-info-group">
                              <h4 className="admin-text-large">{y.year}</h4>
                              <div className="entity-meta-row">
                                 <Calendar className="icon-sm" />
                                 <span>Commences: {y.starts_at}</span>
                              </div>
                           </div>
                           <span className={`academic-status-badge ${y.is_active ? 'active' : ''}`}>
                             {y.is_active ? 'ACTIVE' : (y.year_status || 'INACTIVE')}
                           </span>
                        </div>
                        {y.year_status !== 'ARCHIVED' && (
                          <div className="u-flex-row u-gap-2 u-mt-4">
                            <PremiumButton 
                              variant="glass" 
                              size="sm" 
                              onClick={(e) => { e.stopPropagation(); handleEdit(y, 'year'); }}
                              style={{ width: 'fit-content' }}
                            >
                              <Settings className="icon-xs u-mr-1" /> Modify
                            </PremiumButton>
                          </div>
                        )}
                        <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                            <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                                {data.terms.filter(t => t.year === y.id).length} Terms
                            </span>
                            <span className="u-text-tiny u-uppercase u-text-text-muted">Click to view terms &rarr;</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state-academics">
                      <p>No academic sessions identified in the governance ledger.</p>
                    </div>
                  )
                )}

                {activeTab === 'years' && selectedYearId && (
                  (() => {
                    const yearData = data.years.find(y => y.id === selectedYearId);
                    if (!yearData) return null;
                    const yearTerms = data.terms.filter(t => t.year === selectedYearId);
                    const isArchived = yearData.year_status === 'ARCHIVED';

                    return (
                      <div className="u-flex-col u-w-full">
                        {!selectedTermId ? (
                          <>
                            <div className="u-flex-center-between u-mb-4">
                               <PremiumButton variant="glass" size="sm" onClick={() => setSelectedYearId(null)}>
                                 &larr; Back to Sessions
                               </PremiumButton>
                               {!isArchived && (
                                 <PremiumButton onClick={() => openAddModal('term')} size="sm" variant="primary">
                                   <Plus className="icon-sm icon-margin"/> Add Term
                                 </PremiumButton>
                               )}
                            </div>

                            <div className="subjects-stats-banner u-mb-6">
                               <div className="stat-item">
                                  <Map className="icon-sm" />
                                  <span>Session: <span className="stat-value">{yearData.year}</span></span>
                               </div>
                               <div className="stat-item">
                                  <Calendar className="icon-sm" />
                                  <span>Commences: <span className="stat-value">{yearData.starts_at}</span></span>
                               </div>
                               <div className="stat-item">
                                  <span className={`academic-status-badge ${yearData.is_active ? 'active' : ''}`}>
                                    {yearData.is_active ? 'ACTIVE' : (yearData.year_status || 'INACTIVE')}
                                  </span>
                               </div>
                            </div>

                            <h3 className="admin-subtitle u-mb-4">Terms within {yearData.year}</h3>

                            {yearTerms.length > 0 ? (
                              <div className="academics-card-grid">
                                {yearTerms.map(t => (
                                  <div key={t.id} className="academics-entity-card clickable-card" onClick={() => setSelectedTermId(t.id)} style={{ cursor: 'pointer' }}>
                                    <div className="entity-card-header">
                                       <div className="entity-info-group">
                                          <h4 className="admin-text-large">{t.term_display || t.term}</h4>
                                       </div>
                                       <div className="u-flex-row u-gap-2">
                                          {t.id === focusTermId && <span className="subject-type-badge core">FOCUS</span>}
                                          <span className={`academic-status-badge ${t.is_active ? 'active' : ''}`}>
                                            {t.is_active ? 'ACTIVE' : (t.term_status || 'INACTIVE')}
                                          </span>
                                       </div>
                                    </div>
                                    {!isArchived && t.term_status !== 'CLOSED' && !t.is_locked && (
                                      <div className="u-flex-row u-gap-2 u-mt-4">
                                        <PremiumButton 
                                          variant="glass" 
                                          size="sm" 
                                          onClick={(e) => { e.stopPropagation(); handleEdit(t, 'term'); }}
                                          style={{ width: 'fit-content' }}
                                        >
                                          <Settings className="icon-xs u-mr-1" /> Modify
                                        </PremiumButton>
                                      </div>
                                    )}
                                    <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                        <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                                            {data.assignments.filter(a => a.term === t.id).length} Assignments
                                        </span>
                                        <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="empty-state-academics">
                                <BookOpen className="icon-lg u-mb-4 u-opacity-20" />
                                <p>No terms initialized for this academic session.</p>
                              </div>
                            )}
                          </>
                        ) : (
                          // TERM DETAIL VIEW
                          (() => {
                             const termData = yearTerms.find(t => t.id === selectedTermId);
                             if (!termData) return null;
                             const termAssignments = data.assignments.filter(a => a.term === selectedTermId);

                             return (
                               <div className="term-detail-view fade-in">
                                  <div className="u-flex-center-between u-mb-4">
                                     <PremiumButton variant="glass" size="sm" onClick={() => setSelectedTermId(null)}>
                                       &larr; Back to {yearData.year} Terms
                                     </PremiumButton>
                                     {!isArchived && termData.term_status !== 'CLOSED' && !termData.is_locked && (
                                       <PremiumButton 
                                          variant="glass" 
                                          size="sm" 
                                          onClick={() => handleEdit(termData, 'term')}
                                       >
                                          <Settings className="icon-xs u-mr-2" /> Modify Term Settings
                                       </PremiumButton>
                                     )}
                                  </div>

                                  <div className="subjects-stats-banner u-mb-6" style={{ background: 'rgba(20, 25, 40, 0.4)' }}>
                                     <div className="stat-item">
                                        <BookOpen className="icon-sm" />
                                        <span>Term: <span className="stat-value">{termData.term_display || termData.term}</span></span>
                                     </div>
                                     <div className="stat-item">
                                        <Calendar className="icon-sm" />
                                        <span>Starts: <span className="stat-value">{termData.starts_on || 'Not Set'}</span></span>
                                     </div>
                                     <div className="stat-item">
                                        <Calendar className="icon-sm" />
                                        <span>Ends: <span className="stat-value">{termData.ends_on || 'Not Set'}</span></span>
                                     </div>
                                     <div className="stat-item">
                                        <span className={`academic-status-badge ${termData.is_active ? 'active' : ''}`}>
                                          {termData.is_active ? 'ACTIVE' : (termData.term_status || 'INACTIVE')}
                                        </span>
                                        {termData.is_locked && <span className="subject-type-badge core u-ml-2">LOCKED</span>}
                                     </div>
                                  </div>

                                  <div className="academics-card-grid">
                                     <GlassCard className="academics-entity-card">
                                        <h4 className="admin-subtitle u-mb-2">Academic Settings</h4>
                                        <div className="entity-meta-row u-mb-2">
                                           <Info className="icon-sm" />
                                           <span>Grading Schema: <span className="u-text-white">{termData.grading_criteria_detail?.name || 'Standard Schema'}</span></span>
                                        </div>
                                        <div className="entity-meta-row">
                                           <Users className="icon-sm" />
                                           <span>Max Attendance Days: <span className="u-text-white">{termData.total_attendance_possible || 0}</span></span>
                                        </div>
                                     </GlassCard>

                                     <GlassCard className="academics-entity-card">
                                        <h4 className="admin-subtitle u-mb-2">Term Deployment</h4>
                                        <div className="entity-meta-row u-mb-2">
                                           <Briefcase className="icon-sm" />
                                           <span>Active Teacher Assignments: <span className="u-text-white">{termAssignments.length}</span></span>
                                        </div>
                                        {termData.id === focusTermId && (
                                          <div className="entity-meta-row">
                                             <Zap className="icon-sm u-text-accent" />
                                             <span className="u-text-accent">This is the current operating term.</span>
                                          </div>
                                        )}
                                     </GlassCard>
                                  </div>
                               </div>
                             );
                          })()
                        )}
                      </div>
                    );
                  })()
                )}

                {activeTab === 'depts' && !selectedDeptId && (
                  <div className="u-flex-col u-w-full fade-in">
                    <div className="subjects-stats-banner">
                       <div className="stat-item">
                          <Building2 className="icon-sm" />
                          <span>Total Depts: <span className="stat-value">{data.depts.length}</span></span>
                       </div>
                       <div className="stat-item">
                          <Layers className="icon-sm" />
                          <span>Classes across depts: <span className="stat-value">{data.forms.length}</span></span>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search className="icon-sm" />
                          <input 
                            type="text" 
                            placeholder="Find department..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                    </div>

                    {data.depts.length > 0 ? (
                      <div className="academics-card-grid">
                        {data.depts
                          .filter(d => d.name.toLowerCase().includes(searchTerm.toLowerCase()))
                          .map(d => {
                            const deptForms = data.forms.filter(f => f.department === d.id).length;
                            const deptSubjects = data.subjects.filter(s => s.department === d.id).length;

                            return (
                              <div key={d.id} className="academics-entity-card clickable-card" onClick={() => setSelectedDeptId(d.id)} style={{ cursor: 'pointer' }}>
                                <div className="entity-card-header">
                                   <div className="entity-info-group">
                                      <h4 className="admin-text-large">{d.name}</h4>
                                      <div className="entity-meta-row">
                                         <User className="icon-sm" />
                                         <span>HOD: <span className="u-text-white">{d.head_of_department_name || 'Unassigned'}</span></span>
                                      </div>
                                   </div>
                                   <div className="academic-status-badge active">
                                      Core Dept
                                   </div>
                                </div>
                                <div className="card-stats-row u-mt-2">
                                   <div className="stat-pill active">
                                      <Layers className="icon-xs" />
                                      <span>{deptForms} Classes</span>
                                   </div>
                                   <div className="stat-pill active">
                                      <GraduationCap className="icon-xs" />
                                      <span>{deptSubjects} Subjects</span>
                                   </div>
                                </div>
                                <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                   <PremiumButton variant="glass" size="sm" className="config-btn" onClick={(e) => { e.stopPropagation(); handleEdit(d, 'dept'); }}>
                                      <Settings className="icon-xs icon-margin" /> Modify Dept
                                   </PremiumButton>
                                   <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                </div>
                              </div>
                            );
                          })
                        }
                      </div>
                    ) : (
                      <div className="empty-state-academics">
                         <Building2 className="icon-lg u-mb-4 u-opacity-20" />
                         <p>No departments registered in the school structure.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'depts' && selectedDeptId && (
                  (() => {
                     const deptData = data.depts.find(d => d.id === selectedDeptId);
                     if (!deptData) return null;
                     const deptForms = data.forms.filter(f => f.department === selectedDeptId);
                     const deptSubjects = data.subjects.filter(s => s.department === selectedDeptId);
                     
                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedDeptId(null)}>
                                &larr; Back to Departments
                              </PremiumButton>
                              <div className="u-flex-row u-gap-2">
                                <PremiumButton onClick={() => openAddModal('form')} size="sm" variant="primary">
                                  <Plus className="icon-sm icon-margin"/> Add Class
                                </PremiumButton>
                                <PremiumButton onClick={() => openAddModal('subject')} size="sm" variant="primary">
                                  <Plus className="icon-sm icon-margin"/> Add Subject
                                </PremiumButton>
                              </div>
                           </div>

                           <div className="subjects-stats-banner u-mb-6">
                              <div className="stat-item">
                                 <Building2 className="icon-sm" />
                                 <span>Dept: <span className="stat-value">{deptData.name}</span></span>
                              </div>
                              <div className="stat-item">
                                 <User className="icon-sm" />
                                 <span>HOD: <span className="stat-value">{deptData.head_of_department_name || 'Unassigned'}</span></span>
                              </div>
                              <div className="stat-item">
                                 <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(deptData, 'dept')}>
                                     <Settings className="icon-xs u-mr-1" /> Settings
                                 </PremiumButton>
                              </div>
                           </div>

                           {/* Render Forms */}
                           <h3 className="admin-subtitle u-mb-4">Classes in {deptData.name}</h3>
                           {deptForms.length > 0 ? (
                             <div className="academics-card-grid u-mb-6">
                               {deptForms.map(f => (
                                 <div key={f.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{f.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                         </div>
                                      </div>
                                   </div>
                                   <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                      <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(f, 'form')}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Class
                                      </PremiumButton>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics u-mb-6" style={{ minHeight: '150px' }}>
                               <Layers className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No classes registered in this department.</p>
                             </div>
                           )}

                           {/* Render Subjects */}
                           <h3 className="admin-subtitle u-mb-4 u-mt-4">Subjects in {deptData.name}</h3>
                           {deptSubjects.length > 0 ? (
                             <div className="academics-card-grid">
                               {deptSubjects.map(s => (
                                 <div key={s.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{s.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                         </div>
                                      </div>
                                      <div className="u-flex-row u-gap-2">
                                         {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                         {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                      </div>
                                   </div>
                                   <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                      <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(s, 'subject')}>
                                         <Settings className="icon-xs u-mr-2" /> Modify Subject
                                      </PremiumButton>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics" style={{ minHeight: '150px' }}>
                               <GraduationCap className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No subjects mapped to this department.</p>
                             </div>
                           )}

                        </div>
                     );
                  })()
                )}

                {activeTab === 'subjects' && !selectedSubjectId && (
                  <div className="u-flex-col u-w-full fade-in">
                    <div className="subjects-stats-banner">
                       <div className="stat-item">
                          <TrendingUp className="icon-sm" />
                          <span>Total Subjects: <span className="stat-value">{data.subjects.length}</span></span>
                       </div>
                       <div className="stat-item">
                          <Building2 className="icon-sm" />
                          <span>Departments: <span className="stat-value">{data.depts.length}</span></span>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search className="icon-sm" />
                          <input 
                            type="text" 
                            placeholder="Find subject by name or code..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                       <div className="filter-select-wrapper">
                          <Filter className="icon-sm u-text-muted" />
                          <select 
                            className="academics-filter-select"
                            value={deptFilter}
                            onChange={(e) => setDeptFilter(e.target.value)}
                          >
                             <option value="all">All Departments</option>
                             {data.depts.map(d => (
                               <option key={d.id} value={d.id}>{d.name}</option>
                             ))}
                          </select>
                       </div>
                    </div>

                    {data.subjects.length > 0 ? (
                      // Group subjects by department
                      data.depts
                        .filter(d => deptFilter === 'all' || d.id.toString() === deptFilter.toString())
                        .map(dept => {
                          const deptSubjects = data.subjects.filter(s => 
                            s.department === dept.id && 
                            (s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             s.code.toLowerCase().includes(searchTerm.toLowerCase()))
                          );
                          
                          if (deptSubjects.length === 0 && searchTerm === '' && deptFilter === 'all') return null;
                          if (deptSubjects.length === 0 && (searchTerm !== '' || deptFilter !== 'all')) return null;

                          return (
                            <div key={dept.id} className="subject-group-wrapper">
                               <div className="subject-group-header">
                                  <h3 className="subject-group-title">{dept.name}</h3>
                                  <span className="group-stats-tag">{deptSubjects.length} Items</span>
                               </div>
                               <div className="academics-card-grid">
                                  {deptSubjects.map(s => {
                                    const assignedCount = data.assignments.filter(a => 
                                      a.subject === s.id && a.term === focusTermId
                                    ).length;

                                    return (
                                      <div key={s.id} className="academics-entity-card clickable-card" onClick={() => setSelectedSubjectId(s.id)} style={{ cursor: 'pointer' }}>
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{s.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="u-flex-row u-gap-2">
                                              {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                              {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                           </div>
                                        </div>
                                        <div className="u-flex-col u-gap-2 u-mt-2">
                                           <div className="entity-meta-row">
                                              <Info className="icon-sm" />
                                              <span>Curriculum: <span className="u-text-white u-capitalize">{s.category?.toLowerCase() || 'Standard'}</span></span>
                                           </div>
                                           <div className="card-stats-row">
                                              <div className={`stat-pill ${assignedCount > 0 ? 'active' : 'warning'}`}>
                                                 <Briefcase className="icon-xs" />
                                                 <span>{assignedCount} Teachers Assigned</span>
                                              </div>
                                              <div className="stat-pill">
                                                 <Layers className="icon-xs" />
                                                 <span>{s.forms?.length || 0} Classes</span>
                                              </div>
                                           </div>
                                        </div>
                                        <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                           <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(s, 'subject'); }}>
                                              <Settings className="icon-xs u-mr-2" /> Modify Curriculum
                                           </PremiumButton>
                                           <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                               </div>
                            </div>
                          );
                        })
                    ) : (
                      <div className="empty-state-academics">
                         <GraduationCap className="icon-lg u-mb-4 u-opacity-20" />
                         <p>No subjects deployed to the active curriculum.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'subjects' && selectedSubjectId && (
                  (() => {
                     const subjectData = data.subjects.find(s => s.id === selectedSubjectId);
                     if (!subjectData) return null;
                     const subjectForms = subjectData.forms || [];
                     const subjectAssignments = data.assignments.filter(a => a.subject === selectedSubjectId && a.term === focusTermId);

                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedSubjectId(null)}>
                                &larr; Back to Subjects
                              </PremiumButton>
                              <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(subjectData, 'subject')}>
                                 <Settings className="icon-xs u-mr-2" /> Curriculum Settings
                              </PremiumButton>
                           </div>

                           <div className="subjects-stats-banner u-mb-6">
                              <div className="stat-item">
                                 <TrendingUp className="icon-sm" />
                                 <span>Subject: <span className="stat-value">{subjectData.name}</span></span>
                              </div>
                              <div className="stat-item">
                                 <Hash className="icon-sm" />
                                 <span>Code: <span className="stat-value u-font-mono">{subjectData.code}</span></span>
                              </div>
                              <div className="stat-item">
                                 <Building2 className="icon-sm" />
                                 <span>Dept: <span className="stat-value">{data.depts.find(d => d.id === subjectData.department)?.name || 'Unknown'}</span></span>
                              </div>
                           </div>

                           <div className="academics-card-grid">
                              {/* Left Column: Classes */}
                              <div className="u-flex-col u-gap-4">
                                 <h3 className="admin-subtitle">Deployed Classes ({subjectForms.length})</h3>
                                 {subjectForms.length > 0 ? (
                                   subjectForms.map(f => (
                                     <GlassCard key={f.id} className="academics-entity-card">
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{f.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">Mapped</div>
                                        </div>
                                     </GlassCard>
                                   ))
                                 ) : (
                                   <div className="empty-state-academics" style={{ minHeight: '100px', padding: '1rem' }}>
                                     <p>Not deployed to any classes yet.</p>
                                   </div>
                                 )}
                              </div>

                              {/* Right Column: Teacher Assignments */}
                              <div className="u-flex-col u-gap-4">
                                 <h3 className="admin-subtitle">Active Teacher Assignments ({subjectAssignments.length})</h3>
                                 {subjectAssignments.length > 0 ? (
                                   subjectAssignments.map(a => (
                                     <GlassCard key={a.id} className="academics-entity-card">
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{a.teacher_name}</h4>
                                              <div className="entity-meta-row">
                                                 <Layers className="icon-sm" />
                                                 <span>Class: <span className="u-text-white">{data.forms.find(f => f.id === a.form)?.name || 'Unknown'}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">Teaching</div>
                                        </div>
                                     </GlassCard>
                                   ))
                                 ) : (
                                   <div className="empty-state-academics" style={{ minHeight: '100px', padding: '1rem' }}>
                                     <p>No teachers assigned to this subject for the active term.</p>
                                   </div>
                                 )}
                              </div>
                           </div>
                        </div>
                     );
                  })()
                )}


                {activeTab === 'forms' && !selectedFormId && (
                  <div className="u-flex-col u-w-full">
                    <div className="subjects-stats-banner">
                       <div className="stat-item">
                          <Layers className="icon-sm" />
                          <span>Total Classes: <span className="stat-value">{data.forms.length}</span></span>
                       </div>
                       <div className="stat-item">
                          <Users className="icon-sm" />
                          <span>Total Enrollment: <span className="stat-value">{data.enrollments.length}</span></span>
                       </div>
                    </div>

                    <div className="academics-filter-bar">
                       <div className="search-input-wrapper">
                          <Search className="icon-sm" />
                          <input 
                            type="text" 
                            placeholder="Find class by name or code..." 
                            className="academics-search-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                          />
                       </div>
                       <div className="filter-select-wrapper">
                          <Filter className="icon-sm u-text-muted" />
                          <select 
                            className="academics-filter-select"
                            value={deptFilter}
                            onChange={(e) => setDeptFilter(e.target.value)}
                          >
                             <option value="all">All Departments</option>
                             {data.depts.map(d => (
                               <option key={d.id} value={d.id}>{d.name}</option>
                             ))}
                          </select>
                       </div>
                    </div>

                    {data.forms.length > 0 ? (
                      // Group forms by department
                      data.depts
                        .filter(d => deptFilter === 'all' || d.id.toString() === deptFilter.toString())
                        .map(dept => {
                          const deptForms = data.forms.filter(f => 
                            f.department === dept.id && 
                            (f.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             f.code.toLowerCase().includes(searchTerm.toLowerCase()))
                          );
                          
                          if (deptForms.length === 0) return null;

                          return (
                            <div key={dept.id} className="subject-group-wrapper">
                               <div className="subject-group-header">
                                  <h3 className="subject-group-title">{dept.name} Classes</h3>
                                  <span className="group-stats-tag">{deptForms.length} Units</span>
                               </div>
                               <div className="academics-card-grid">
                                  {deptForms.map(f => {
                                    const enrollmentCount = data.enrollments.filter(e => 
                                      e.form === f.id && e.academic_year === focusYearId
                                    ).length;

                                    return (
                                      <div key={f.id} className="academics-entity-card clickable-card" onClick={() => setSelectedFormId(f.id)} style={{ cursor: 'pointer' }}>
                                        <div className="entity-card-header">
                                           <div className="entity-info-group">
                                              <h4 className="admin-text-large">{f.name}</h4>
                                              <div className="entity-meta-row">
                                                 <Hash className="icon-sm" />
                                                 <span>Code: <span className="u-text-white u-font-mono">{f.code}</span></span>
                                              </div>
                                           </div>
                                           <div className="academic-status-badge active">
                                              Active Class
                                           </div>
                                        </div>
                                        <div className="u-flex-col u-gap-2 u-mt-2">
                                           <div className="entity-meta-row">
                                              <Layers className="icon-sm" />
                                              <span>Organization Level: <span className="u-text-white">Form {f.name.split(' ')[1] || 'Unit'}</span></span>
                                           </div>
                                           <div className="card-stats-row">
                                              <div className={`stat-pill ${enrollmentCount > 0 ? 'active' : 'warning'}`}>
                                                 <Users className="icon-xs" />
                                                 <span>{enrollmentCount} Enrolled</span>
                                              </div>
                                              <div className="stat-pill">
                                                 <UserCheck className="icon-xs" />
                                                 <span>{f.capacity || '40'} Cap</span>
                                              </div>
                                           </div>
                                        </div>
                                        <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                                           <PremiumButton variant="glass" size="sm" onClick={(e) => { e.stopPropagation(); handleEdit(f, 'form'); }}>
                                              <Settings className="icon-xs u-mr-2" /> Manage Class
                                           </PremiumButton>
                                           <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                               </div>
                            </div>
                          );
                        })
                    ) : (
                      <div className="empty-state-academics">
                         <Layers className="icon-lg u-mb-4 u-opacity-20" />
                         <p>Institutional forms or grade levels not found.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'forms' && selectedFormId && (
                  (() => {
                     const formData = data.forms.find(f => f.id === selectedFormId);
                     if (!formData) return null;
                     const formSubjects = data.subjects.filter(s => s.forms && s.forms.some(sf => sf.id === selectedFormId));
                     const formEnrollments = data.enrollments.filter(e => e.form === selectedFormId && e.academic_year === focusYearId);

                     return (
                        <div className="u-flex-col u-w-full fade-in">
                           <div className="u-flex-center-between u-mb-4">
                              <PremiumButton variant="glass" size="sm" onClick={() => setSelectedFormId(null)}>
                                &larr; Back to Classes
                              </PremiumButton>
                              <PremiumButton variant="glass" size="sm" onClick={() => handleEdit(formData, 'form')}>
                                 <Settings className="icon-xs u-mr-2" /> Class Settings
                              </PremiumButton>
                           </div>

                           <div className="subjects-stats-banner u-mb-6">
                              <div className="stat-item">
                                 <Layers className="icon-sm" />
                                 <span>Class: <span className="stat-value">{formData.name}</span></span>
                              </div>
                              <div className="stat-item">
                                 <Hash className="icon-sm" />
                                 <span>Code: <span className="stat-value u-font-mono">{formData.code}</span></span>
                              </div>
                              <div className="stat-item">
                                 <Users className="icon-sm" />
                                 <span>Enrolled: <span className="stat-value">{formEnrollments.length}</span> / {formData.capacity || 40}</span>
                              </div>
                           </div>

                           <h3 className="admin-subtitle u-mb-4">Subjects Taught in {formData.name}</h3>
                           {formSubjects.length > 0 ? (
                             <div className="academics-card-grid">
                               {formSubjects.map(s => (
                                 <div key={s.id} className="academics-entity-card">
                                   <div className="entity-card-header">
                                      <div className="entity-info-group">
                                         <h4 className="admin-text-large">{s.name}</h4>
                                         <div className="entity-meta-row">
                                            <Hash className="icon-sm" />
                                            <span>Code: <span className="u-text-white u-font-mono">{s.code}</span></span>
                                         </div>
                                      </div>
                                      <div className="u-flex-row u-gap-2">
                                         {s.is_core && <span className="subject-type-badge core">CORE</span>}
                                         {s.is_elective && <span className="subject-type-badge elective">ELECTIVE</span>}
                                      </div>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           ) : (
                             <div className="empty-state-academics" style={{ minHeight: '150px' }}>
                               <BookOpen className="icon-lg u-mb-4 u-opacity-20" />
                               <p>No subjects are currently mapped to this class.</p>
                             </div>
                           )}
                        </div>
                     );
                  })()
                )}

              </div>
            )}
      </GlassCard>

      {/* MODALS */}
      <PremiumModal 
        isOpen={modalOpen === 'year'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Academic Year" : "Add Academic Year"}
        footer={
          <PremiumButton type="submit" form="year-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Initialize Year"}
          </PremiumButton>
        }
      >
        <form id="year-form" onSubmit={(e) => handleSubmit(e, 'year')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
          <div className="academics-input-group">
            <label className="academics-label">Year Label (e.g. 2026/2027)</label>
            <input name="year" required className="academics-input-premium" defaultValue={editingItem?.year} />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Start Date</label>
            <input name="starts_at" type="date" required className="academics-input-premium" defaultValue={editingItem?.starts_at} />
          </div>
          {!editingItem && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
              <input type="checkbox" name="is_active" id="active_year" defaultChecked={false} />
              <label htmlFor="active_year" className="admin-subtitle" style={{ margin: 0 }}>Set as Active Year</label>
            </div>
          )}
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'term'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Academic Term" : "Add Academic Term"}
        footer={
          <PremiumButton type="submit" form="term-form" loading={submitting} variant="primary" className="full-width">
             {editingItem ? "Commit Changes" : "Create Term"}
          </PremiumButton>
        }
      >
        <form id="term-form" onSubmit={(e) => handleSubmit(e, 'term')} className="academics-form-stack">
          {error && <div className="academics-form-error">{error}</div>}
          <div className="academics-input-group">
            <label className="academics-label">
                Academic Year
            </label>
            <select 
                name="year" 
                required 
                className="academics-input-premium" 
                defaultValue={editingItem?.year || selectedYearId || ''}
                disabled={!!selectedYearId}
            >
              {data.years.map(y => <option key={y.id} value={y.id}>{y.year} {y.is_active ? '(Active)' : ''}</option>)}
            </select>
            {selectedYearId && <input type="hidden" name="year" value={selectedYearId} />}
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Term Identifier</label>
            <select name="term" required className="academics-input-premium" defaultValue={editingItem?.term}>
              <option value="FIRST_TERM">First Term</option>
              <option value="SECOND_TERM">Second Term</option>
              <option value="THIRD_TERM">Third Term</option>
            </select>
          </div>
          {!editingItem && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <input type="checkbox" name="is_active" id="active_term" defaultChecked={false} />
              <label htmlFor="active_term" className="admin-subtitle" style={{ margin: 0 }}>Set as Active Term</label>
            </div>
          )}
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'dept'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Department" : "Add Department"}
        footer={
          <PremiumButton type="submit" form="dept-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Create Department"}
          </PremiumButton>
        }
      >
        <form id="dept-form" onSubmit={(e) => handleSubmit(e, 'dept')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Department Name</label>
            <input name="name" required placeholder="e.g. JHS, Science" className="academics-input-premium" defaultValue={editingItem?.name} />
          </div>
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'subject'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Institutional Subject" : "Add Institutional Subject"}
        footer={
          <PremiumButton type="submit" form="subject-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Update Subject Deployment" : "Deploy Subject"}
          </PremiumButton>
        }
      >
        <form id="subject-form" onSubmit={(e) => handleSubmit(e, 'subject')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Parent Department</label>
            <select name="department" required className="academics-input-premium" defaultValue={editingItem?.department}>
              <option value="">Select Department</option>
              {data.depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Subject Name</label>
              <input name="name" required placeholder="e.g. Mathematics" className="academics-input-premium" defaultValue={editingItem?.name} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">Subject Code</label>
              <input name="code" required placeholder="e.g. MATH" className="academics-input-premium" defaultValue={editingItem?.code} />
            </div>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Curriculum Category</label>
            <select name="category" className="academics-input-premium" defaultValue={editingItem?.category}>
              <option value="ACADEMIC">Academic / Standard</option>
              <option value="VOCATIONAL">Vocational / Technical</option>
              <option value="INTERNAL">Institutional / Internal</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Subject Type</label>
            <div className="academics-radio-group">
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="CORE" defaultChecked={!editingItem || editingItem.is_core} /> Core
               </label>
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="ELECTIVE" defaultChecked={editingItem?.is_elective} /> Elective
               </label>
               <label className="academics-radio-option">
                 <input type="radio" name="subject_type" value="OPTIONAL" defaultChecked={!editingItem?.is_core && !editingItem?.is_elective} /> Optional
               </label>
            </div>
          </div>

          <div className="academics-input-group">
            <label className="academics-label">Map to Classes (Select Multiple)</label>
            <select name="forms" multiple className="academics-input-premium academics-multi-select" defaultValue={editingItem?.forms?.map(f => f.id)}>
              {data.forms.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <p className="u-text-tiny u-text-text-muted u-mt-1 u-italic">Hold Ctrl (Cmd) to select multiple classes.</p>
          </div>
        </form>
      </PremiumModal>

      <PremiumModal 
        isOpen={modalOpen === 'form'} 
        onClose={() => setModalOpen(null)} 
        title={editingItem ? "Modify Form / Class" : "Add Form / Class"}
        footer={
          <PremiumButton type="submit" form="class-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Changes" : "Add Class"}
          </PremiumButton>
        }
      >
        <form id="class-form" onSubmit={(e) => handleSubmit(e, 'form')} className="academics-form-stack">
          <div className="academics-input-group">
            <label className="academics-label">Department</label>
            <select name="department" required className="academics-input-premium" defaultValue={editingItem?.department}>
              {data.depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="academics-grid-compact">
            <div className="academics-input-group">
              <label className="academics-label">Class Name</label>
              <input name="name" required placeholder="JHS 1A" className="academics-input-premium" defaultValue={editingItem?.name} />
            </div>
            <div className="academics-input-group">
              <label className="academics-label">Capacity / Size</label>
              <input name="capacity" type="number" className="academics-input-premium" defaultValue={editingItem?.capacity || 40} />
            </div>
          </div>
        </form>
      </PremiumModal>

      <AuditBlockerModal 
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        blockers={auditBlockers}
        type={auditType}
      />
    </div>
  );
}
