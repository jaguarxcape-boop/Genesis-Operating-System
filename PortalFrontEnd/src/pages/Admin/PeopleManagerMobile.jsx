import React from 'react';
import { BookOpen, Building2, CheckCircle2, ShieldAlert } from 'lucide-react';

import GenesisLoader from '../../components/Common/GenesisLoader';
import PremiumButton from '../../components/Common/PremiumButton';
import Pagination from '../../components/Common/Pagination';

import './PeopleManagerMobile.css';

function StatusPill({ isActive }) {
  return (
    <span className={`status-indicator ${isActive ? 'active' : 'inactive'}`}>
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

function LabelRow({ label, value }) {
  return (
    <div className="mobile-label-row">
      <div className="mobile-label">{label}</div>
      <div className="mobile-value">{value}</div>
    </div>
  );
}

export default function PeopleManagerMobile({
  activeTab,
  loading,
  pending,
  students,
  staff,
  currentPage,
  itemsPerPage,
  paginatedData,
  setSelectedPerson,
  onApprove,
  onPageChange,
  searchQuery,
  selectedDept,
  selectedForm,
  setSearchQuery,
  setSelectedDept,
  setSelectedForm,
  departments,
  forms,
  isArchitectureReady,
  roadmap,
  handleResync,
  isModalOpen,
  setIsModalOpen,
  isBatchModalOpen,
  setIsBatchModalOpen,
  setSelectedPersonRole,
  isMobile,
  filteredStudentsCount,
  filteredStaffCount,
}) {
  return (
    <div className="people-mobile-content">
      <GenesisLoader loading={loading} message={`Retrieving ${activeTab} metadata...`} />

      {loading ? (
        <div className="u-text-center u-text-text-muted u-py-8">
          Synchronizing with Genesis Core...
        </div>
      ) : activeTab === 'approvals' ? (
        <div className="people-mobile-list">
          {pending.length === 0 ? (
            <p className="u-text-center u-text-text-muted u-py-8">
              No pending approvals at the moment.
            </p>
          ) : (
            pending.map((user) => (
              <div
                key={user.uuid || user.id}
                className="mobile-approval-card"
              >
                <div className="mobile-approval-header">
                  <div className="user-avatar-placeholder">
                    {user.first_name?.[0]}
                  </div>

                  <div className="mobile-approval-name">
                    <div className="u-font-semibold u-text-white">
                      {user.first_name} {user.last_name}
                    </div>
                    <div className="u-text-xs u-text-text-muted">
                      {user.email} • Requested Role:{' '}
                      <span className="role-badge">{user.role}</span>
                    </div>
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

                <div className="mobile-approval-actions">
                  <PremiumButton
                    onClick={() => onApprove(user.uuid || user.id)}
                    variant="glass"
                    size="sm"
                  >
                    <CheckCircle2 className="icon-sm u-mr-2" /> Approve Access
                  </PremiumButton>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="people-mobile-list">
          {paginatedData.length === 0 ? (
            <p className="u-text-center u-text-text-muted u-py-8">
              {activeTab === 'students'
                ? 'No students found matching your filters.'
                : 'No staff found matching your filters.'}
            </p>
          ) : (
            paginatedData.map((row) => (
              <div
                key={row.id}
                className="mobile-person-card"
                onClick={() => setSelectedPerson(row)}
              >
                <div className="mobile-person-name-row">
                  <div className="u-text-white u-font-medium">
                    {row.user_first_name} {row.user_last_name}
                  </div>
                </div>

                {activeTab === 'students' ? (
                  <div className="mobile-grid">
                    <LabelRow label="Student ID" value={row.admission_number} />
                    <LabelRow label="Email" value={row.user_email} />
                    <LabelRow label="Class" value={row.form_name || 'Unassigned'} />
                    <LabelRow label="Dept." value={row.department_name || 'None'} />
                    <LabelRow label="Gender" value={row.gender} />
                    <LabelRow label="Status" value={<StatusPill isActive={row.is_active} />} />
                  </div>
                ) : (
                  <div className="mobile-grid">
                    <LabelRow label="Employee ID" value={row.employee_id} />
                    <LabelRow label="Email" value={row.user_email} />
                    <LabelRow label="Dept." value={row.department_name || 'None'} />
                    <LabelRow
                      label="Assigned Class"
                      value={row.assigned_form_names || 'None'}
                    />
                    <LabelRow label="Specialization" value={row.specialization} />
                    <LabelRow label="Status" value={<StatusPill isActive={row.is_active} />} />
                  </div>
                )}
              </div>
            ))
          )}

          <Pagination
            currentPage={currentPage}
            totalItems={activeTab === 'students' ? filteredStudentsCount : filteredStaffCount}
            itemsPerPage={itemsPerPage}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}

