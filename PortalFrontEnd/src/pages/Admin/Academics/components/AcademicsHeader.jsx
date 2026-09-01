import React from 'react';
import { Plus } from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function AcademicsHeader({
  activeTab,
  selectedDeptId,
  selectedFormId,
  selectedSubjectId,
  selectedYearId,
  data,
  setSelectedDeptId,
  setSelectedFormId,
  setSelectedSubjectId,
  openAddModal,
  sidebarOpen,
  setSidebarOpen
}) {
  return (
    <header className="content-header-minimal">
      <div className="header-breadcrumbs">
        <span
          className="breadcrumb-root"
          onClick={() => {
            setSelectedDeptId(null);
            setSelectedFormId(null);
            setSelectedSubjectId(null);
          }}
          style={{ cursor: 'pointer' }}
        >
          Academics
        </span>
        <span className="breadcrumb-divider">/</span>
        <span
          className={`breadcrumb-item ${!selectedDeptId && !selectedYearId ? 'active' : ''}`}
          onClick={() => {
            setSelectedDeptId(null);
            setSelectedFormId(null);
            setSelectedSubjectId(null);
          }}
          style={{ cursor: 'pointer' }}
        >
          {activeTab === 'years' ? 'Sessions' : 'Departments'}
        </span>

        {selectedDeptId && (
          <>
            <span className="breadcrumb-divider">/</span>
            <span
              className={`breadcrumb-item ${!selectedFormId && !selectedSubjectId ? 'active' : ''}`}
              onClick={() => {
                setSelectedFormId(null);
                setSelectedSubjectId(null);
              }}
              style={{ cursor: 'pointer' }}
            >
              {data.depts.find(d => d.id === selectedDeptId)?.name}
            </span>
          </>
        )}

        {selectedFormId && (
          <>
            <span className="breadcrumb-divider">/</span>
            <span className="breadcrumb-item active">
              {data.forms.find(f => f.id === selectedFormId)?.name}
            </span>
          </>
        )}

        {selectedSubjectId && !selectedFormId && (
          <>
            <span className="breadcrumb-divider">/</span>
            <span className="breadcrumb-item active">
              {data.subjects.find(s => s.id === selectedSubjectId)?.name}
            </span>
          </>
        )}
      </div>

      <div className="header-actions-group">
        {activeTab === 'depts' && !selectedDeptId && (
          <PremiumButton onClick={() => openAddModal('dept')} size="sm" variant="primary">
            <Plus size={16} /> New Dept
          </PremiumButton>
        )}
      </div>
    </header>
  );
}

