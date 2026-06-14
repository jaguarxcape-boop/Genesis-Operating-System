import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, UserPlus, CheckCircle2, Search, Filter, ShieldAlert, RefreshCw, BookOpen, Building2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { getPendingUsers, approveUser, getStudents, getStaff } from '../../api/admin/people';
import { getDepartments, getForms } from '../../api/admin/academics';

import RegistrationModal from '../../components/Admin/RegistrationModal';
import BatchOnboardingModal from '../../components/Admin/BatchOnboardingModal';
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer';
import Pagination from '../../components/Common/Pagination';
import GenesisLoader from '../../components/Common/GenesisLoader';
import './PeopleManager.css';
import './AdminCommon.css';

export default function PeopleManager() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'approvals');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState(null);
  
  const [pending, setPending] = useState([]);
  const [students, setStudents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  
  const [departments, setDepartments] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedForm, setSelectedForm] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const { roadmap, bootstrapAuth } = useAuthStore();
  const isArchitectureReady = roadmap?.structural_ready && roadmap?.curriculum_ready;

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
    if (searchParams.get('batch') === 'true') {
      setIsBatchModalOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedDept, selectedForm, activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch metadata if not loaded
      if (departments.length === 0 || forms.length === 0) {
        const [deptRes, formRes] = await Promise.all([getDepartments(), getForms()]);
        setDepartments(deptRes?.results || (Array.isArray(deptRes) ? deptRes : []));
        setForms(formRes?.results || (Array.isArray(formRes) ? formRes : []));
      }

      const delay = new Promise(resolve => setTimeout(resolve, 1200)); // Simulation delay

      if (activeTab === 'approvals') {
        const [res] = await Promise.all([getPendingUsers(), delay]);
        setPending(res?.results || (Array.isArray(res) ? res : []));
      }
      if (activeTab === 'students') {
        const [res] = await Promise.all([getStudents(), delay]);
        setStudents(res?.results || (Array.isArray(res) ? res : []));
      }
      if (activeTab === 'staff') {
        const [res] = await Promise.all([getStaff(), delay]);
        setStaff(res?.results || (Array.isArray(res) ? res : []));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (uuid) => {
    try {
      await approveUser(uuid);
      setPending(pending.filter(u => u.uuid !== uuid));
    } catch (e) {
      console.error('Failed to approve user', e);
    }
  };

  const handleResync = async () => {
    setLoading(true);
    if (bootstrapAuth) await bootstrapAuth();
    await fetchData();
    setLoading(false);
  };

  const getFilteredData = () => {
    const q = searchQuery.toLowerCase();
    
    let baseData = [];
    if (activeTab === 'students') baseData = students;
    else if (activeTab === 'staff') baseData = staff;
    else return [];

    return baseData.filter(item => {
      // Search matching
      const nameMatch = `${item.user_first_name} ${item.user_last_name}`.toLowerCase().includes(q) ||
                        item.user_email?.toLowerCase().includes(q) ||
                        (item.admission_number || item.employee_id)?.toLowerCase().includes(q);
      
      if (!nameMatch) return false;

      // Department matching
      if (selectedDept !== 'all' && String(item.department) !== String(selectedDept)) {
        return false;
      }

      // Form matching
      if (selectedForm !== 'all') {
        if (activeTab === 'students' && String(item.form) !== String(selectedForm)) {
          return false;
        }
        if (activeTab === 'staff') {
          // item.assigned_forms is a list of IDs
          const assignedIds = item.assigned_forms || [];
          if (!assignedIds.map(String).includes(String(selectedForm))) {
            return false;
          }
        }
      }

      return true;
    });
  };

  const filteredData = getFilteredData();
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (!roadmap?.structural_ready && !loading) {
    return (
      <div className="container-premium u-flex u-items-center u-justify-center u-min-h-60vh">
        <GlassCard className="u-max-w-md u-text-center u-p-8">
          <ShieldAlert className="u-w-16 u-h-16 u-text-accent-gold u-mx-auto u-mb-6" />
          <h2 className="u-text-2xl u-font-bold u-text-white u-mb-4">Governance Lock Active</h2>
          <p className="u-text-text-muted u-mb-8">
            Personnel enrollment is restricted until the institutional architecture is established. 
            If you have already created your departments and forms, please trigger a secure re-sync.
          </p>
          <div className="u-flex-col u-gap-3">
            <PremiumButton variant="primary" onClick={() => window.location.href = '/admin/academics'}>
               Setup Academics Core
            </PremiumButton>
            <PremiumButton variant="glass" onClick={handleResync}>
               <RefreshCw className="icon-sm u-mr-2" /> Re-sync Governance Core
            </PremiumButton>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="container-premium people-hub-container">
      <RegistrationModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onSuccess={() => fetchData()} 
      />

      <BatchOnboardingModal 
        isOpen={isBatchModalOpen} 
        onClose={() => {
          setIsBatchModalOpen(false);
          if (searchParams.get('batch') === 'true') {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('batch');
            setSearchParams(nextParams);
          }
        }} 
        onSuccess={() => fetchData()} 
        departments={departments}
        forms={forms}
      />

      <PersonDetailDrawer 
        person={selectedPerson} 
        role={activeTab === 'students' ? 'STUDENT' : 'STAFF'} 
        onClose={() => setSelectedPerson(null)} 
        onUpdateSuccess={() => fetchData()}
      />
      
      <div className="admin-header">
        <div>
          <h1 className="admin-title u-text-white">People & <span className="u-text-gradient-imperial">Accounts</span></h1>
          <p className="admin-subtitle">Manage students, staff, and account approvals.</p>
        </div>
        
        {isArchitectureReady ? (
          <div className="u-flex u-gap-3">
            <PremiumButton variant="glass" size="md" onClick={() => setIsBatchModalOpen(true)}>
              <Users className="icon-sm u-mr-2" /> Batch Onboarding
            </PremiumButton>
            <PremiumButton variant="primary" size="md" onClick={() => setIsModalOpen(true)}>
              <UserPlus className="icon-sm u-mr-2" /> Add Student or Staff
            </PremiumButton>
          </div>
        ) : (
          <div className="governance-warning-badge">
            <ShieldAlert className="u-w-4 u-h-4 u-text-accent-gold" />
            <span className="u-text-xs u-font-bold u-text-accent-gold u-uppercase u-tracking-tighter">
              Registration Locked: {!roadmap?.structural_ready ? "Define Classes" : "Define Subjects"}
            </span>
          </div>
        )}
      </div>

      <GlassCard className="u-p-0 u-overflow-hidden" hover={false}>
        <div className="directory-tabs">
          <button 
            className={`tab-trigger ${activeTab === 'approvals' ? 'active' : ''}`}
            onClick={() => { setActiveTab('approvals'); setSearchQuery(''); setSelectedDept('all'); setSelectedForm('all'); }}
          >
            Pending Approvals ({activeTab === 'approvals' ? pending.length : '...'})
          </button>
          <button 
            className={`tab-trigger ${activeTab === 'students' ? 'active' : ''}`}
            onClick={() => { setActiveTab('students'); setSearchQuery(''); setSelectedDept('all'); setSelectedForm('all'); }}
          >
            Students Directory
          </button>
          <button 
            className={`tab-trigger ${activeTab === 'staff' ? 'active' : ''}`}
            onClick={() => { setActiveTab('staff'); setSearchQuery(''); setSelectedDept('all'); setSelectedForm('all'); }}
          >
            Staff Directory
          </button>
        </div>

        {activeTab !== 'approvals' && (
          <div className="directory-controls">
            <div className="search-input-wrapper">
              <Search className="search-icon-inside u-w-4 u-h-4" />
              <input 
                type="text"
                placeholder={activeTab === 'students' ? "Search students by name, ID or email..." : "Search staff by name or ID..."}
                className="search-input-premium"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <div className="filter-group-premium">
              <select 
                className="filter-select-premium"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
              >
                <option value="all">All Departments</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name || d.get_name_display}</option>
                ))}
              </select>

              <select 
                className="filter-select-premium"
                value={selectedForm}
                onChange={(e) => setSelectedForm(e.target.value)}
              >
                <option value="all">All Classes</option>
                {forms.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="directory-content" style={{ position: 'relative', minHeight: '400px' }}>
          <GenesisLoader loading={loading} message={`Retrieving ${activeTab} metadata...`} />
          
          {loading ? (
            <div className="u-text-center u-text-text-muted u-py-8">Synchronizing with Genesis Core...</div>
          ) : activeTab === 'approvals' ? (
            <div className="approvals-list">
              {pending.length === 0 ? (
                <p className="u-text-center u-text-text-muted u-py-8">No pending approvals at the moment.</p>
              ) : (
                pending.map(user => (
                  <div key={user.uuid || user.id} className="approval-card">
                    <div className="u-flex-1">
                      <div className="approval-user-info">
                        <div className="user-avatar-placeholder">
                          {user.first_name?.[0]}
                        </div>
                        <div>
                          <h4 className="u-font-semibold u-text-white">{user.first_name} {user.last_name}</h4>
                          <p className="u-text-xs u-text-text-muted">{user.email} • Requested Role: <span className="role-badge">{user.role}</span></p>
                        </div>
                      </div>

                      {user.role === 'TEACHER' && (
                        <div className="approval-restrictions">
                          <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                            <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Governance Lockdown:
                          </p>
                          <ul className="restrictions-list">
                            <li>Cannot login to the portal or access assigned classes.</li>
                            <li>Restricted from recording attendance or academic marks.</li>
                            <li>No access to institutional reports or student rosters.</li>
                            <li>Cannot communicate with parents or students via the system.</li>
                            <li>Profile remains invisible in the institutional directory.</li>
                          </ul>
                        </div>
                      )}

                      {user.role === 'STUDENT' && (
                        <div className="approval-restrictions">
                          <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                            <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Enrollment Pending:
                          </p>
                          <ul className="restrictions-list">
                            <li>Portal access is disabled for this student.</li>
                            <li>Cannot view report cards or academic results.</li>
                            <li>Restricted from viewing financial ledger or paying fees.</li>
                            <li>Invisible to teachers in class lists and attendance registers.</li>
                            <li>Institutional identity remains 'Pending' in the registry.</li>
                          </ul>
                        </div>
                      )}
                    </div>

                    <PremiumButton onClick={() => handleApprove(user.uuid)} variant="glass" size="sm">
                      <CheckCircle2 className="icon-sm u-mr-2" /> Approve Access
                    </PremiumButton>
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'students' ? (
            <div className="table-scroll-container">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th><div className="u-flex u-items-center u-gap-1"><BookOpen className="u-w-3-5 u-h-3-5" /> Class</div></th>
                    <th><div className="u-flex u-items-center u-gap-1"><Building2 className="u-w-3-5 u-h-3-5" /> Dept.</div></th>
                    <th>Gender</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="u-text-center u-py-8 u-text-text-muted">No students found matching your filters.</td>
                    </tr>
                  ) : (
                    paginatedData.map(s => (
                      <tr key={s.id} onClick={() => setSelectedPerson(s)}>
                        <td className="id-cell">{s.admission_number}</td>
                        <td className="name-cell">
                          <p className="u-text-white u-font-medium">{s.user_first_name} {s.user_last_name}</p>
                          <p className="subtext">{s.user_email}</p>
                        </td>
                        <td className="u-text-text-secondary">{s.form_name || 'Unassigned'}</td>
                        <td className="u-text-text-secondary">{s.department_name || 'None'}</td>
                        <td className="u-text-text-secondary">{s.gender}</td>
                        <td>
                          <span className={`status-indicator ${s.is_active ? 'active' : 'inactive'}`}>
                            {s.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <Pagination 
                currentPage={currentPage}
                totalItems={filteredData.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </div>
          ) : (
            <div className="table-scroll-container">
               <table className="directory-table">
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <th>Name</th>
                    <th><div className="u-flex u-items-center u-gap-1"><Building2 className="u-w-3-5 u-h-3-5" /> Dept.</div></th>
                    <th><div className="u-flex u-items-center u-gap-1"><BookOpen className="u-w-3-5 u-h-3-5" /> Assigned Class</div></th>
                    <th>Specialization</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="u-text-center u-py-8 u-text-text-muted">No staff found matching your filters.</td>
                    </tr>
                  ) : (
                    paginatedData.map(t => (
                      <tr key={t.id} onClick={() => setSelectedPerson(t)}>
                        <td className="id-cell">{t.employee_id}</td>
                        <td className="name-cell">
                          <p className="u-text-white u-font-medium">{t.user_first_name} {t.user_last_name}</p>
                          <p className="subtext">{t.user_email}</p>
                        </td>
                        <td className="u-text-text-secondary">{t.department_name || 'None'}</td>
                        <td className="u-text-text-secondary u-text-xs">{t.assigned_form_names || 'None'}</td>
                        <td className="u-text-text-secondary">{t.specialization}</td>
                        <td>
                          <span className={`status-indicator ${t.is_active ? 'active' : 'inactive'}`}>
                            {t.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <Pagination 
                currentPage={currentPage}
                totalItems={filteredData.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
