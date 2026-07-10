import React, { useEffect, useMemo, useState } from 'react';
import { useArchiveStore } from '../../../store/archiveStore';
import { archiveApi } from '../../../api/admin/archives';
import { Search } from 'lucide-react';
import ArchiveStudentHistoryDrawer from './ArchiveStudentHistoryDrawer';

const AttendanceArchiveTab = () => {
  const { selectedYearId, selectedTermId, forms, loadSavedFilter } = useArchiveStore();
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [formId, setFormId] = useState('');

  const [sortKey, setSortKey] = useState('student_name');
  const [sortDir, setSortDir] = useState('asc');

  const [selectedStudentId, setSelectedStudentId] = useState(null);

  useEffect(() => {
    // Load default saved filter on mount
    loadSavedFilter('attendance').then(saved => {
      if (saved?.form_id) setFormId(String(saved.form_id));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedYearId) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYearId, selectedTermId]);


  const loadData = async () => {
    setIsLoading(true);
    try {
      const response = await archiveApi.getAttendance(selectedYearId, { term_id: selectedTermId || undefined });
      setData(response || []);
    } catch (error) {
      console.error("Failed to load attendance archive data:", error);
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
      setSortDir(key === 'percentage' ? 'desc' : 'asc');
    }
  };

  const SortHeader = ({ label, sortKeyForHeader }) => {
    const isActive = sortKey === sortKeyForHeader;
    return (
      <th
        className={`archive-sort-th ${isActive ? 'active' : ''}`}
        onClick={() => toggleSort(sortKeyForHeader)}
        role="button"
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          {label}
          {isActive && <span className="archive-sort-indicator">{sortDir === 'asc' ? '▲' : '▼'}</span>}
        </span>
      </th>
    );
  };

  const filteredAndSortedData = useMemo(() => {
    let result = [...data];

    // Filter by search
    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter(
        (item) =>
          item.student_name?.toLowerCase().includes(query) ||
          item.admission_number?.toLowerCase().includes(query)
      );
    }

    // Filter by form
    if (formId) {
      const selectedForm = forms.find((f) => String(f.id) === String(formId));
      if (selectedForm) {
        const formNameLower = selectedForm.name.toLowerCase();
        result = result.filter((item) => item.form_name?.toLowerCase() === formNameLower);
      }
    }

    // Sort
    result.sort((a, b) => {
      let valA = a[sortKey];
      let valB = b[sortKey];

      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }

      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [data, search, formId, sortKey, sortDir, forms]);

  const getProgressColor = (percent) => {
    if (percent >= 90) return '#4caf50'; // green
    if (percent >= 75) return 'var(--genesis-gold)'; // gold
    return '#f44336'; // red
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
            placeholder="Search student or admission number..."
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
      </div>

      <div className="genesis-table-wrapper" style={{ flex: 1, overflow: 'auto' }}>
        {isLoading ? (
          <div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
          </div>
        ) : filteredAndSortedData.length === 0 ? (
          <div className="empty-state">No attendance records found for this scope.</div>
        ) : (
          <table className="genesis-table genesis-illuminated" style={{ width: '100%' }}>
            <thead>
              <tr>
                <SortHeader label="Student Name" sortKeyForHeader="student_name" />
                <SortHeader label="Admission #" sortKeyForHeader="admission_number" />
                <th>Class / Form</th>
                <SortHeader label="Days Present" sortKeyForHeader="present_days" />
                <SortHeader label="Attendance Rate" sortKeyForHeader="percentage" />
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedData.map((row) => (
                <tr
                  key={row.student_id}
                  onClick={() => handleRowClick(row.student_id)}
                  style={{ cursor: 'pointer' }}
                  title="Click to view student trajectory"
                >
                  <td style={{ fontWeight: '500' }}>{row.student_name}</td>
                  <td>{row.admission_number}</td>
                  <td>{row.form_name || '-'}</td>
                  <td>
                    <span style={{ fontWeight: '600' }}>{row.present_days}</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}> / {row.total_days} days</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          flex: 1,
                          height: '8px',
                          background: 'rgba(255, 255, 255, 0.08)',
                          borderRadius: '4px',
                          overflow: 'hidden',
                          minWidth: '80px',
                          maxWidth: '120px'
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${row.percentage}%`,
                            background: getProgressColor(row.percentage),
                            borderRadius: '4px',
                            transition: 'width 0.4s ease'
                          }}
                        />
                      </div>
                      <span style={{ fontWeight: 'bold', minWidth: '45px', color: getProgressColor(row.percentage) }}>
                        {row.percentage}%
                      </span>
                    </div>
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

export default AttendanceArchiveTab;
