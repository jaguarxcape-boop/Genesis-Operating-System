import React, { useEffect, useMemo, useState } from 'react';
import { useArchiveStore } from '../../../store/archiveStore';
import { archiveApi } from '../../../api/admin/archives';
import { Search } from 'lucide-react';
import ArchiveStudentHistoryDrawer from './ArchiveStudentHistoryDrawer';

const DEFAULT_STATUS = 'ALL';

const EnrollmentArchiveTab = () => {
  const { selectedYearId, forms, fetchForms, loadSavedFilter, saveFilter } = useArchiveStore();
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [search, setSearch] = useState('');

  useEffect(() => {
    if (forms.length === 0) fetchForms();
    // Load default saved filter on mount
    loadSavedFilter('enrollment').then(saved => {
      if (saved) {
        if (saved.form_id) setFormId(String(saved.form_id));
        if (saved.status) setStatus(saved.status);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [status, setStatus] = useState(DEFAULT_STATUS);
  const [formId, setFormId] = useState('');

  const [sortKey, setSortKey] = useState('enrollment_date');
  const [sortDir, setSortDir] = useState('desc');

  const [selectedStudentId, setSelectedStudentId] = useState(null);

  const orderingParam = useMemo(() => {
    // backend expects ordering=<key> and direction=<asc|desc>
    // keys supported: student_name, admission_number, enrollment_date, status
    return sortKey;
  }, [sortKey]);

  useEffect(() => {
    if (selectedYearId) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYearId, search, status, formId, sortKey, sortDir]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const response = await archiveApi.getEnrollments(selectedYearId, {
        search: search || undefined,
        status: status !== DEFAULT_STATUS ? status : undefined,
        form_id: formId ? formId : undefined,
        ordering: orderingParam,
        direction: sortDir,
      });
      setData(response.results || response || []);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRowClick = (studentId) => {
    if (studentId) {
      setSelectedStudentId(studentId);
    }
  };

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'enrollment_date' ? 'desc' : 'asc');
    }
  };

  const SortHeader = ({ label, sortKeyForHeader }) => {
    const isActive = sortKey === sortKeyForHeader;
    return (
      <th
        className={`archive-sort-th ${isActive ? 'active' : ''}`}
        onClick={() => toggleSort(sortKeyForHeader)}
        role="button"
      >
        <span>{label}</span>
        {isActive && <span className="archive-sort-indicator">{sortDir === 'asc' ? '▲' : '▼'}</span>}
      </th>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="archive-filter-bar">
        <div className="archive-filter-search">
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)',
            }}
          />
          <input
            type="text"
            placeholder="Search student name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select className="archive-filter-select" value={formId} onChange={(e) => setFormId(e.target.value)}>
          <option value="">All Forms</option>
          {forms.map((form) => (
            <option key={form.id} value={form.id}>
              {form.name}
            </option>
          ))}
        </select>

        <select className="archive-filter-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value={DEFAULT_STATUS}>All Statuses</option>
          <option value="PROMOTED">PROMOTED</option>
          <option value="REPEATED">REPEATED</option>
          <option value="WITHDRAWN">WITHDRAWN</option>
        </select>
      </div>

      <div className="genesis-table-wrapper" style={{ flex: 1, overflow: 'auto' }}>
        {isLoading ? (
          <div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
          </div>
        ) : data.length === 0 ? (
          <div className="empty-state">No enrollment records found for this year.</div>
        ) : (
          <table className="genesis-table genesis-illuminated" style={{ width: '100%' }}>
            <thead>
              <tr>
                <SortHeader label="Student Name" sortKeyForHeader="student_name" />
                <SortHeader label="Admission #" sortKeyForHeader="admission_number" />
                <th>Form</th>
                <SortHeader label="Enrollment Date" sortKeyForHeader="enrollment_date" />
                <SortHeader label="Final Status" sortKeyForHeader="status" />
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => handleRowClick(row.student_id)}
                  style={{ cursor: row.student_id ? 'pointer' : 'default' }}
                  title={row.student_id ? 'Click to view full history' : ''}
                >
                  <td style={{ fontWeight: '500' }}>{row.student_name}</td>
                  <td>{row.admission_number}</td>
                  <td>{row.form_name}</td>
                  <td>{row.enrollment_date}</td>
                  <td>
                    <span
                      style={{
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontSize: '0.8rem',
                        background: row.status === 'PROMOTED' ? 'rgba(0, 255, 0, 0.1)' : 'rgba(255, 255, 255, 0.1)',
                        color: row.status === 'PROMOTED' ? '#4caf50' : 'var(--text-secondary)',
                      }}
                    >
                      {row.status || 'Archived'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ArchiveStudentHistoryDrawer studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
    </div>
  );
};

export default EnrollmentArchiveTab;

